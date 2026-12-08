import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";

export const avatarPath = (uid: string) => `${uid}/avatar.jpg`;

/** Merchant profile picture from the public "avatars" bucket, falling back to the business initial. */
export default function Avatar({ uid, name, size = 40, version = 0 }: { uid: string; name: string; size?: number; version?: number }) {
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [uid, version]);
  const src = uid && version > 0 ? `${supabase.storage.from("avatars").getPublicUrl(avatarPath(uid)).data.publicUrl}?v=${version}` : "";
  return (
    <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.42 }}>
      {src && !broken ? <img src={src} alt="" onError={() => setBroken(true)} /> : (name.trim()[0] || "P").toUpperCase()}
    </span>
  );
}

/** Centre-crop to a square and shrink to 256px JPEG so uploads stay tiny (about 20 KB). */
export async function squareJpeg(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const s = Math.min(bmp.width, bmp.height), N = 256;
  const c = document.createElement("canvas"); c.width = c.height = N;
  c.getContext("2d")!.drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, 0, 0, N, N);
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("encode"))), "image/jpeg", 0.88));
}
