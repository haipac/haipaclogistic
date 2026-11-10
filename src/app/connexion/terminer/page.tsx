"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { isSignInWithEmailLink, signInWithEmailLink } from "firebase/auth";
import { getFirebaseClient } from "@/lib/firebase/client";

export default function FinishSignInPage() {
  const [email, setEmail] = useState("");
  const [needsEmail, setNeedsEmail] = useState(false);
  const [message, setMessage] = useState("Vérification du lien…");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let mounted = true;
    void (async () => {
      await Promise.resolve();
      if (!mounted) return;
      setReady(true);
      const savedEmail = window.localStorage.getItem("haipacEmailForSignIn") ?? "";
      setEmail(savedEmail);
      try {
        const { auth } = getFirebaseClient();
        if (!isSignInWithEmailLink(auth, window.location.href)) {
          setError("Ce lien de connexion n’est pas valide ou a déjà été utilisé.");
          setMessage("");
          return;
        }
        if (!savedEmail) {
          setNeedsEmail(true);
          setMessage("Saisissez l’adresse e-mail à laquelle ce lien a été envoyé.");
          return;
        }
        void finish(auth, savedEmail);
      } catch {
        setError("La connexion n’est pas encore configurée pour cet environnement.");
        setMessage("");
      }
    })();
    return () => { mounted = false; };
  }, []);

  async function finish(auth: ReturnType<typeof getFirebaseClient>["auth"], address: string) {
    setLoading(true);
    setError("");
    setMessage("Connexion en cours…");
    try {
      const credential = await signInWithEmailLink(auth, address.trim(), window.location.href);
      window.localStorage.removeItem("haipacEmailForSignIn");
      const idToken = await credential.user.getIdToken();
      const response = await fetch("/api/v1/account", {
        method: "POST",
        headers: { Authorization: "Bearer " + idToken },
      });
      if (!response.ok) throw new Error("ACCOUNT_SETUP_FAILED");
      const claimToken = window.localStorage.getItem("haipacClaimToken");
      if (claimToken) {
        const claimResponse = await fetch("/api/v1/claims", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: "Bearer " + idToken },
          body: JSON.stringify({ token: claimToken }),
        });
        if (claimResponse.ok) {
          window.localStorage.removeItem("haipacClaimToken");
          window.location.replace("/compte");
        } else {
          window.location.replace("/revendiquer?pending=1");
        }
        return;
      }
      window.location.replace("/compte");
    } catch {
      setError("Le lien a expiré ou l’adresse ne correspond pas. Demandez un nouveau lien.");
      setMessage("");
    } finally {
      setLoading(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      const { auth } = getFirebaseClient();
      await finish(auth, email);
    } catch {
      setError("La connexion n’est pas encore configurée pour cet environnement.");
    }
  }

  return (
    <main className="auth-page">
      <Link className="auth-back" href="/">← Retour à l’accueil</Link>
      <section className="auth-card" aria-labelledby="finish-title">
        <span className="auth-emblem" aria-hidden="true">✓</span>
        <span className="section-kicker">LIEN DE CONNEXION</span>
        <h1 id="finish-title">Presque terminé.</h1>
        {ready && needsEmail ? (
          <form className="auth-form" onSubmit={submit}>
            <label htmlFor="finish-email">Confirmez votre adresse e-mail</label>
            <input id="finish-email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
            <button className="button button-primary" type="submit" disabled={loading}>Continuer</button>
          </form>
        ) : null}
        <p className="auth-status" role="status" aria-live="polite">{message || error}</p>
        {error ? <Link className="text-link" href="/connexion">Demander un nouveau lien →</Link> : null}
      </section>
    </main>
  );
}
