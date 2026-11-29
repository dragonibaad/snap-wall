import { useEffect, useState } from "react";
import type { ChangeEvent } from "react";
import { Authenticator } from "@aws-amplify/ui-react";
import { generateClient } from "aws-amplify/data";
import { fetchAuthSession, signInWithRedirect } from "aws-amplify/auth";
import { getUrl, uploadData } from "aws-amplify/storage";
import type { Schema } from "../amplify/data/resource";
import outputs from "../amplify_outputs.json";

const client = generateClient<Schema>();
const statsUrl = (outputs as { custom?: { statsApiUrl?: string } }).custom
  ?.statsApiUrl;

type Photo = Schema["Photo"]["type"];

function PhotoCard({ photo }: { photo: Photo }) {
  const [url, setUrl] = useState<string>();

  useEffect(() => {
    getUrl({ path: photo.s3Key }).then((r) => setUrl(r.url.toString()));
  }, [photo.s3Key]);

  return (
    <figure style={{ margin: 0 }}>
      {url ? (
        <img
          src={url}
          alt={photo.caption ?? ""}
          style={{ width: "100%", borderRadius: 8 }}
        />
      ) : (
        <div style={{ height: 160, background: "#eee", borderRadius: 8 }} />
      )}
      <figcaption>{photo.caption}</figcaption>
    </figure>
  );
}

function Board({ user, onSignOut }: { user: string; onSignOut: () => void }) {
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [count, setCount] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0); // bump this to reload the board

  useEffect(() => {
    let cancelled = false;

    (async () => {
      const { data } = await client.models.Photo.list();
      if (!cancelled) setPhotos(data);

      if (statsUrl) {
        const session = await fetchAuthSession();
        const token = session.tokens?.idToken?.toString() ?? "";
        const res = await fetch(statsUrl, {
          headers: { Authorization: token },
        });
        if (res.ok && !cancelled) {
          const body = await res.json();
          setCount(body.photoCount);
        }
      }
    })().catch((err) => console.error("Failed to load board", err));

    return () => {
      cancelled = true;
    };
  }, [version]);

  const onUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      const path = `pictures/${crypto.randomUUID()}-${file.name}`;
      await uploadData({
        path,
        data: file,
        options: { contentType: file.type },
      }).result;
      await client.models.Photo.create({ caption: file.name, s3Key: path });
      setVersion((v) => v + 1);
    } finally {
      setBusy(false);
      e.target.value = "";
    }
  };

  return (
    <main style={{ maxWidth: 960, margin: "0 auto", padding: 16 }}>
      <header
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <h1>Snap Wall</h1>
        <div>
          <span>{user} · </span>
          <button onClick={onSignOut}>Sign out</button>
        </div>
      </header>

      <p>Total photos (REST /stats): {count ?? "…"}</p>

      <input type="file" accept="image/*" onChange={onUpload} disabled={busy} />
      {busy && <p>Uploading…</p>}

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))",
          gap: 12,
          marginTop: 16,
        }}
      >
        {photos.map((p) => (
          <PhotoCard key={p.id} photo={p} />
        ))}
      </div>
    </main>
  );
}

export default function App() {
  return (
    <Authenticator
      socialProviders={["google"]}
      components={{
        Header: () => (
          <button onClick={() => signInWithRedirect({ provider: "Google" })}>
            Sign in with Google
          </button>
        ),
      }}
    >
      {({ signOut, user }) => (
        <Board
          user={user?.signInDetails?.loginId ?? "signed in"}
          onSignOut={() => signOut?.()}
        />
      )}
    </Authenticator>
  );
}
