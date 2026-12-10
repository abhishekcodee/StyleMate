"""fal.ai queue client for the try-on model and garment/outfit image generation."""
import base64
import logging
import time
from urllib.parse import urlsplit

import httpx

from app.core.config import get_settings
from app.core.errors import IntegrationUnavailable, ProviderError
from app.services.images import normalise

log = logging.getLogger(__name__)
GIVE_UP_AFTER = 3600  # seconds; finished files leave fal's CDN by then


class JobFailed(Exception):
    """The provider finished the job without a result."""


def require_fal(feature: str) -> None:
    if not get_settings().fal_configured:
        raise IntegrationUnavailable(
            f"{feature} is not connected on this server yet. An administrator needs to add a fal.ai key.",
            service="fal",
        )


def _request(method: str, url: str, **kw) -> httpx.Response:
    headers = {"Authorization": f"Key {get_settings().fal_key}", **kw.pop("headers", {})}
    try:
        res = httpx.request(method, url, headers=headers, timeout=60, **kw)
    except httpx.HTTPError as exc:
        raise ProviderError("The image service could not be reached. Try again.") from exc
    if res.status_code in (401, 403):
        log.error("fal.ai rejected the configured key (%s)", res.status_code)
        raise IntegrationUnavailable(
            "The image service rejected its credentials. An administrator needs to check the fal.ai key and balance.",
            service="fal",
        )
    return res


def _submit(model: str, payload: dict) -> dict:
    res = _request(
        "POST", f"https://queue.fal.run/{model}", json=payload,
        # Generated files expire from fal's CDN within the hour; we keep our own private copy.
        headers={"X-Fal-Object-Lifecycle-Preference": '{"expiration_duration_seconds": 3600}'},
    )
    if res.status_code >= 400:
        log.error("fal.ai submit failed: %s %s", res.status_code, res.text[:300])
        raise ProviderError("The image service did not accept this request. Try again.")
    data = res.json()
    for field in ("status_url", "response_url"):
        if urlsplit(data[field]).hostname != "queue.fal.run":  # our key is sent to these
            raise ProviderError("The image service returned an unexpected address.")
    return {**{k: data[k] for k in ("request_id", "status_url", "response_url")}, "submitted": int(time.time())}


def submit_tryon(person: bytes, garment: bytes, category: str) -> dict:
    return _submit(get_settings().fal_tryon_model, {
        "model_image": _data_uri(person), "garment_image": _data_uri(garment), "category": category,
        "mode": "quality", "output_format": "jpeg",
    })


def submit_image(prompt: str) -> dict:
    return _submit(get_settings().fal_image_model, {
        "prompt": prompt, "image_size": "portrait_4_3", "num_images": 1, "output_format": "jpeg",
    })


def poll(job: dict) -> bytes | None:
    """Image bytes when finished, None while running. Raises JobFailed when there is no result to have."""
    late = time.time() - job.get("submitted", time.time()) > GIVE_UP_AFTER
    try:
        image = _collect(job)
    except ProviderError:
        if not late:
            raise
        image = None
    if image is None and late:
        _forget(job)
        raise JobFailed("The image service took too long. Try again.")
    return image


def _collect(job: dict) -> bytes | None:
    res = _request("GET", job["status_url"])
    if res.status_code == 404:
        raise JobFailed("The image service no longer has this job.")
    if res.status_code >= 400:
        raise ProviderError("The image service returned an error. Try again.")
    status = res.json()
    if status.get("status") != "COMPLETED":
        return None
    if status.get("error"):
        log.error("fal.ai job failed: %s", str(status["error"])[:300])
        _forget(job)
        raise JobFailed("The image service could not process these images. Try a clearer, front-facing photo.")
    res = _request("GET", job["response_url"])
    if res.status_code >= 500:
        raise ProviderError("The image service returned an error. Try again.")
    images = res.json().get("images") if res.status_code == 200 else None
    if not images:
        log.error("fal.ai result failed: %s %s", res.status_code, res.text[:300])
        _forget(job)
        raise JobFailed("The image service could not process these images. Try a clearer, front-facing photo.")
    data, _, _ = normalise(_download(images[0]["url"]))
    _forget(job)
    return data


def _download(url: str) -> bytes:
    if url.startswith("data:"):
        return base64.b64decode(url.split(",", 1)[1])
    parts = urlsplit(url)
    host = parts.hostname or ""
    if parts.scheme != "https" or not (host == "fal.media" or host.endswith((".fal.media", ".fal.ai", ".fal.run"))):
        raise ProviderError("The image service returned an unexpected address.")
    try:
        res = httpx.get(url, timeout=60)
        res.raise_for_status()
    except httpx.HTTPError as exc:
        raise ProviderError("The finished image could not be collected. Try again.") from exc
    return res.content


def _forget(job: dict) -> None:
    """Ask fal to erase the photograph we sent. Needs a full-access key; its retention period applies otherwise."""
    try:
        res = httpx.delete(
            f"https://api.fal.ai/v1/models/requests/{job['request_id']}/payloads",
            headers={"Authorization": f"Key {get_settings().fal_key}"}, timeout=15,
        )
        if res.status_code >= 400:
            log.warning("fal.ai payload deletion returned %s", res.status_code)
    except httpx.HTTPError:
        log.warning("fal.ai payload deletion did not complete")


def _data_uri(data: bytes) -> str:
    return "data:image/jpeg;base64," + base64.b64encode(data).decode()
