import React, { useState } from 'react';
import { signInAnonymously } from 'firebase/auth';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';

type CreatorGenre = 'Drama' | 'Romance' | 'Horror' | 'Thriller' | 'Anime';
type SubmissionStatus = 'idle' | 'submitting' | 'success' | 'error';

interface CreatorFormState {
  creatorName: string;
  socialHandle: string;
  email: string;
  seriesTitle: string;
  genre: CreatorGenre;
  videoUrl: string;
  rightsConfirmed: boolean;
}

const INITIAL_FORM_STATE: CreatorFormState = {
  creatorName: '',
  socialHandle: '',
  email: '',
  seriesTitle: '',
  genre: 'Drama',
  videoUrl: '',
  rightsConfirmed: false,
};

const WEB3FORMS_ENDPOINT = 'https://api.web3forms.com/submit';
const WEB3FORMS_ACCESS_KEY = '1cf6a6bd-bbe1-44ae-94ca-5ee93136033e';

export default function CreatorSubmissionForm() {
  const [form, setForm] = useState<CreatorFormState>(INITIAL_FORM_STATE);
  const [status, setStatus] = useState<SubmissionStatus>('idle');

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!form.rightsConfirmed) return;

    const creatorName = form.creatorName.trim().slice(0, 80);
    const socialHandle = form.socialHandle.trim().slice(0, 80);
    const email = form.email.trim().slice(0, 120);
    const seriesTitle = form.seriesTitle.trim().slice(0, 100);
    const videoUrl = form.videoUrl.trim().slice(0, 2000);

    if (!creatorName || !socialHandle || email.length < 3 || !seriesTitle || videoUrl.length < 5) {
      setStatus('error');
      return;
    }

    setStatus('submitting');

    try {
      const response = await fetch(WEB3FORMS_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          access_key: WEB3FORMS_ACCESS_KEY,
          subject: `New DramaWin Creator Submission: ${seriesTitle}`,
          from_name: 'DramaWin Creator Partner Portal',
          replyto: email,
          creatorName,
          socialHandle,
          email,
          seriesTitle,
          genre: form.genre,
          videoUrl,
          rightsConfirmed: 'Confirmed (100% Rights & Non-Exclusive Streaming Permission)',
          message: [
            `Creator / Studio Name: ${creatorName}`,
            `Social Media Handle: ${socialHandle}`,
            `Contact Email: ${email}`,
            `Series Title: ${seriesTitle}`,
            `Genre: ${form.genre}`,
            `Video Link: ${videoUrl}`,
            `Rights Confirmed: Yes`,
          ].join('\n'),
        }),
      });

      const payload = (await response.json().catch(() => null)) as {
        success?: boolean;
        message?: string;
      } | null;

      if (!response.ok || (payload && payload.success === false)) {
        throw new Error(payload?.message || `HTTP ${response.status}`);
      }

      // Save backup copy to Firestore creator_submissions
      try {
        let uid = auth.currentUser?.uid;
        if (!uid) {
          const cred = await signInAnonymously(auth);
          uid = cred.user.uid;
        }
        try {
          await addDoc(collection(db, 'creator_submissions'), {
            uid,
            creatorName,
            socialHandle,
            email,
            seriesTitle,
            genre: form.genre,
            videoUrl,
            rightsConfirmed: true,
            approvalStatus: 'pending',
            createdAt: serverTimestamp(),
          });
        } catch (firestoreErr) {
          handleFirestoreError(firestoreErr, OperationType.CREATE, 'creator_submissions');
        }
      } catch (backupErr) {
        console.error('Firestore backup skipped:', backupErr);
      }

      setStatus('success');
      setForm(INITIAL_FORM_STATE);
    } catch (err) {
      console.error(err);
      setStatus('error');
    }
  };

  return (
    <div className="bg-[#240A12] border border-[#5C1D2E]/50 rounded-2xl p-5 text-white shadow-xl shadow-black/40">
      <div className="flex items-center justify-between gap-2 mb-2">
        <h3 className="text-lg font-display font-bold text-white">
          🎬 Creator Partner Portal
        </h3>
        <span className="text-[11px] font-bold bg-[#E11D48]/20 text-[#FDA4AF] border border-[#5C1D2E]/50 px-2.5 py-1 rounded-full shrink-0">
          Get Featured
        </span>
      </div>
      <p className="text-xs text-zinc-300 mb-4 leading-relaxed">
        Submit your original short drama or AI series to get featured on DramaWin with full creator credit.
      </p>

      {status === 'success' ? (
        <div className="bg-[#2E0D17] border border-[#E11D48]/50 rounded-xl p-4 text-center space-y-1.5">
          <p className="text-sm font-bold text-white">Submission Received!</p>
          <p className="text-xs text-zinc-300">
            We will review your series and reach out via email or DM within 48 hours.
          </p>
          <button
            type="button"
            onClick={() => setStatus('idle')}
            className="mt-2 inline-block text-xs font-semibold text-[#FDA4AF] underline hover:text-white cursor-pointer"
          >
            Submit another series
          </button>
        </div>
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
          <input
            type="text"
            required
            maxLength={80}
            placeholder="Creator / Studio Name"
            aria-label="Creator / Studio Name"
            value={form.creatorName}
            onChange={(e) => setForm({ ...form, creatorName: e.target.value })}
            className="w-full bg-[#0D0B0E] border border-[#5C1D2E]/50 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-[#E11D48] outline-none transition"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              type="text"
              required
              maxLength={80}
              placeholder="Social Media Handle (TikTok/YouTube/IG)"
              aria-label="Social Media Handle (TikTok/YouTube/IG)"
              value={form.socialHandle}
              onChange={(e) => setForm({ ...form, socialHandle: e.target.value })}
              className="w-full bg-[#0D0B0E] border border-[#5C1D2E]/50 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-[#E11D48] outline-none transition"
            />
            <input
              type="email"
              required
              maxLength={120}
              placeholder="Contact Email"
              aria-label="Contact Email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full bg-[#0D0B0E] border border-[#5C1D2E]/50 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-[#E11D48] outline-none transition"
            />
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <input
              type="text"
              required
              maxLength={100}
              placeholder="Series Title"
              aria-label="Series Title"
              value={form.seriesTitle}
              onChange={(e) => setForm({ ...form, seriesTitle: e.target.value })}
              className="col-span-2 bg-[#0D0B0E] border border-[#5C1D2E]/50 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-[#E11D48] outline-none transition"
            />
            <select
              aria-label="Genre"
              value={form.genre}
              onChange={(e) => setForm({ ...form, genre: e.target.value as CreatorGenre })}
              className="bg-[#0D0B0E] border border-[#5C1D2E]/50 rounded-xl px-2.5 py-2.5 text-sm text-zinc-200 focus:border-[#E11D48] outline-none transition"
            >
              <option value="Drama">Drama</option>
              <option value="Romance">Romance</option>
              <option value="Horror">Horror</option>
              <option value="Thriller">Thriller</option>
              <option value="Anime">Anime</option>
            </select>
          </div>

          <input
            type="url"
            required
            maxLength={2000}
            placeholder="Video Link (Google Drive, Dropbox, or MP4 URL)"
            aria-label="Video Link (Google Drive, Dropbox, or MP4 URL)"
            value={form.videoUrl}
            onChange={(e) => setForm({ ...form, videoUrl: e.target.value })}
            className="w-full bg-[#0D0B0E] border border-[#5C1D2E]/50 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-[#E11D48] outline-none transition"
          />

          <label className="flex items-start gap-2.5 text-xs text-zinc-300 pt-1 cursor-pointer">
            <input
              type="checkbox"
              required
              checked={form.rightsConfirmed}
              onChange={(e) => setForm({ ...form, rightsConfirmed: e.target.checked })}
              className="mt-0.5 accent-[#E11D48]"
            />
            <span>
              I confirm I own 100% of the rights to this video and grant DramaWin non-exclusive permission to stream it.
            </span>
          </label>

          {status === 'error' && (
            <p className="text-xs text-rose-400 font-medium">Something went wrong. Please try again.</p>
          )}

          <button
            type="submit"
            disabled={status === 'submitting'}
            className="w-full bg-[#E11D48] hover:brightness-110 active:scale-[0.99] text-white font-bold py-3 rounded-xl text-sm transition shadow-lg shadow-[#E11D48]/25 cursor-pointer disabled:opacity-60"
          >
            {status === 'submitting' ? 'Submitting...' : 'Submit Series for Review'}
          </button>
        </form>
      )}
    </div>
  );
}
