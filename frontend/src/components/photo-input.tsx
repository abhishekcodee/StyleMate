"use client";
import { Camera, RefreshCcw, Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useToast } from "./providers";
import { Button } from "./ui";

/** Choose a file or take a picture, see it, then replace or confirm it. */
export function PhotoInput({ action, busy, onSubmit, facing = "user" }: {
  action: string; busy: boolean; onSubmit: (file: Blob) => void; facing?: "user" | "environment";
}) {
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [picked, setPicked] = useState<{ file: Blob; url: string; camera: boolean } | null>(null);

  useEffect(() => {
    if (video.current) video.current.srcObject = stream;
    return () => stream?.getTracks().forEach((t) => t.stop());
  }, [stream]);
  useEffect(() => () => { if (picked) URL.revokeObjectURL(picked.url); }, [picked]);

  const choose = (file: Blob, camera = false) => {
    if (file.size > 25_000_000) return toast("That file is over 25 MB. Choose a smaller photo.", true);
    setPicked({ file, url: URL.createObjectURL(file), camera });
  };
  const openCamera = async () => {
    try {
      setStream(await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1600 }, height: { ideal: 1600 } } }));
      setPicked(null);
    } catch {
      toast("The camera isn't available. Allow camera access in your browser, or upload a photo.", true);
    }
  };
  const capture = () => {
    const v = video.current;
    if (!v?.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = v.videoWidth;
    canvas.height = v.videoHeight;
    canvas.getContext("2d")!.drawImage(v, 0, 0);
    canvas.toBlob((b) => { if (b) choose(b, true); setStream(null); }, "image/jpeg", 0.92);
  };

  return (
    <div>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" tabIndex={-1} aria-label="Choose a photo"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) choose(f); e.target.value = ""; }} />
      <div className="flex min-h-72 items-center justify-center bg-mist"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f?.type.startsWith("image/")) choose(f); }}>
        {stream ? (
          <video ref={video} autoPlay playsInline muted className={`max-h-[60dvh] w-full object-contain ${facing === "user" ? "-scale-x-100" : ""}`} />
        ) : picked ? (
          // eslint-disable-next-line @next/next/no-img-element -- local preview
          <img src={picked.url} alt="Your chosen photo" className="max-h-[60dvh] object-contain" />
        ) : (
          <div className="flex flex-col items-center gap-4 p-8 text-center">
            <div className="flex flex-wrap justify-center gap-3">
              <Button onClick={() => input.current?.click()}><Upload className="size-4" aria-hidden />Upload a photo</Button>
              <Button variant="outline" onClick={openCamera}><Camera className="size-4" aria-hidden />Use camera</Button>
            </div>
            <p className="text-sm text-smoke">JPEG, PNG or WebP</p>
          </div>
        )}
      </div>
      {(stream || picked) && (
        <div className="mt-4 flex flex-wrap gap-3">
          {stream ? (
            <><Button onClick={capture}><Camera className="size-4" aria-hidden />Take photo</Button><Button variant="outline" onClick={() => setStream(null)}>Cancel</Button></>
          ) : picked && (
            <>
              <Button busy={busy} onClick={() => onSubmit(picked.file)}>{action}</Button>
              <Button variant="outline" disabled={busy} onClick={() => (picked.camera ? openCamera() : input.current?.click())}><RefreshCcw className="size-4" aria-hidden />{picked.camera ? "Retake" : "Replace"}</Button>
              <Button variant="quiet" disabled={busy} onClick={() => setPicked(null)}>Remove</Button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
