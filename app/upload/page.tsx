"use client";

import { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import { ref, uploadBytesResumable, getDownloadURL } from "firebase/storage";
import { collection, addDoc, serverTimestamp } from "firebase/firestore";
import { onAuthStateChanged } from "firebase/auth";
import { auth, db, storage } from "@/lib/firebase";
import { calcTempoLabel, type FileType } from "@/lib/types";

const KEYS = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B",
              "Cm", "C#m", "Dm", "D#m", "Em", "Fm", "F#m", "Gm", "G#m", "Am", "A#m", "Bm"];

async function getPdfPageCount(file: File): Promise<number> {
  const { getDocument, GlobalWorkerOptions } = await import("pdfjs-dist");
  GlobalWorkerOptions.workerSrc = "/pdf.worker.mjs";
  const arrayBuffer = await file.arrayBuffer();
  const pdf = await getDocument({ data: arrayBuffer }).promise;
  return pdf.numPages;
}

export default function UploadPage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [uid, setUid] = useState<string | null>(null);
  const [nickname, setNickname] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [key, setKey] = useState("C");
  const [bpm, setBpm] = useState<number>(120);
  const [progress, setProgress] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    return onAuthStateChanged(auth, async (user) => {
      if (!user) { router.replace("/login"); return; }
      const { doc, getDoc } = await import("firebase/firestore");
      const snap = await getDoc(doc(db, "users", user.uid));
      const data = snap.data();
      if (!data?.nickname) { router.replace("/setup-nickname"); return; }
      setUid(user.uid);
      setNickname(data.nickname);
    });
  }, [router]);

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;

    const allowed = ["image/jpeg", "image/png", "application/pdf"];
    if (!allowed.includes(f.type)) {
      setError("JPG, PNG, PDF 파일만 업로드 가능합니다.");
      return;
    }
    setError("");
    setFile(f);

    if (f.type !== "application/pdf") {
      const url = URL.createObjectURL(f);
      setPreview(url);
    } else {
      setPreview(null);
    }

    if (!title) setTitle(f.name.replace(/\.[^.]+$/, ""));
  }

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!file || !uid) return;

    setUploading(true);
    setError("");

    try {
      const timestamp = Date.now();
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const storagePath = `scores/${uid}/${timestamp}_${safeName}`;
      const storageRef = ref(storage, storagePath);

      const fileType: FileType = file.type === "application/pdf" ? "pdf" : "image";
      const pageCount = fileType === "pdf" ? await getPdfPageCount(file) : undefined;

      await new Promise<void>((resolve, reject) => {
        const task = uploadBytesResumable(storageRef, file);
        task.on(
          "state_changed",
          (snap) => setProgress(Math.round((snap.bytesTransferred / snap.totalBytes) * 100)),
          reject,
          () => resolve()
        );
      });

      const fileURL = await getDownloadURL(storageRef);
      const tempoLabel = calcTempoLabel(bpm);

      await addDoc(collection(db, "scores"), {
        title: title.trim(),
        fileURL,
        fileType,
        uploaderUid: uid,
        uploaderNickname: nickname,
        key,
        bpm,
        tempoLabel,
        ...(pageCount !== undefined && { pageCount }),
        createdAt: serverTimestamp(),
      });

      router.replace("/scores");
    } catch (err) {
      console.error("[upload]", err);
      setError("업로드에 실패했습니다. 다시 시도해주세요.");
      setUploading(false);
      setProgress(0);
    }
  }

  if (!uid) {
    return (
      <div className="flex items-center justify-center min-h-screen text-gray-400">
        로딩 중...
      </div>
    );
  }

  return (
    <main className="min-h-screen bg-gray-50 py-10 px-4">
      <div className="max-w-lg mx-auto bg-white rounded-2xl shadow-md p-8">
        <h1 className="text-2xl font-bold mb-6">악보 업로드</h1>

        <form onSubmit={handleUpload} className="flex flex-col gap-5">
          {/* 파일 선택 */}
          <div
            onClick={() => fileInputRef.current?.click()}
            className="border-2 border-dashed border-gray-300 rounded-xl p-6 text-center cursor-pointer hover:border-blue-400 transition-colors"
          >
            {preview ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={preview} alt="preview" className="max-h-48 mx-auto object-contain rounded" />
            ) : file ? (
              <p className="text-gray-700 font-medium">{file.name}</p>
            ) : (
              <p className="text-gray-400">클릭하여 파일 선택<br /><span className="text-sm">JPG · PNG · PDF</span></p>
            )}
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".jpg,.jpeg,.png,.pdf"
            className="hidden"
            onChange={handleFileChange}
          />

          {/* 제목 */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">제목</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="악보 제목"
              required
              className="w-full px-4 py-2.5 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* 키 + BPM */}
          <div className="flex gap-3">
            <div className="flex-1">
              <label className="block text-sm font-medium text-gray-700 mb-1">키</label>
              <select
                value={key}
                onChange={(e) => setKey(e.target.value)}
                className="w-full px-4 py-2.5 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
              >
                {KEYS.map((k) => <option key={k} value={k}>{k}</option>)}
              </select>
            </div>
            <div className="flex-1">
              <label className="block text-sm font-medium text-gray-700 mb-1">
                BPM <span className="text-gray-400 font-normal">({calcTempoLabel(bpm)})</span>
              </label>
              <input
                type="number"
                value={bpm}
                min={20}
                max={300}
                onChange={(e) => setBpm(Number(e.target.value))}
                className="w-full px-4 py-2.5 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          {error && <p className="text-red-500 text-sm">{error}</p>}

          {uploading && (
            <div className="w-full bg-gray-200 rounded-full h-2">
              <div
                className="bg-blue-600 h-2 rounded-full transition-all"
                style={{ width: `${progress}%` }}
              />
            </div>
          )}

          <button
            type="submit"
            disabled={uploading || !file || !title.trim()}
            className="w-full py-3 bg-blue-600 text-white rounded-xl hover:bg-blue-700 transition-colors disabled:opacity-50 font-medium"
          >
            {uploading ? `업로드 중... ${progress}%` : "업로드"}
          </button>
        </form>
      </div>
    </main>
  );
}
