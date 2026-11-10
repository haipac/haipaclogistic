"use client";

import Link from "next/link";
import { onAuthStateChanged, sendSignInLinkToEmail, type User } from "firebase/auth";
import { FormEvent, useEffect, useState } from "react";
import { getFirebaseClient } from "@/lib/firebase/client";

const TOKEN_KEY = "haipacClaimToken";

export default function ClaimShipmentPage() {
  const [email, setEmail] = useState("");
  const [user, setUser] = useState<User | null>(null);
  const [message, setMessage] = useState("Vérification du lien sécurisé…");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function claim(currentUser: User, token: string) {
    setLoading(true); setError(""); setMessage("Rattachement du colis à votre compte…");
    try {
      const idToken = await currentUser.getIdToken();
      const response = await fetch("/api/v1/claims", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` },
        body: JSON.stringify({ token }),
      });
      if (!response.ok) throw new Error("CLAIM_FAILED");
      localStorage.removeItem(TOKEN_KEY);
      setMessage("Colis rattaché. Ouverture de votre espace…");
      window.location.replace("/compte");
    } catch {
      setError("Ce lien a expiré, a déjà été utilisé ou l’adresse de connexion est différente de celle du destinataire.");
      setMessage("");
    } finally { setLoading(false); }
  }

  useEffect(() => {
    let unsubscribe = () => {};
    let mounted = true;
    void (async () => {
      await Promise.resolve();
      if (!mounted) return;
      const params = new URLSearchParams(window.location.search);
      const linkToken = params.get("token");
      if (linkToken && /^[A-Za-z0-9_-]{40,60}$/.test(linkToken)) {
        localStorage.setItem(TOKEN_KEY, linkToken);
        window.history.replaceState(null, "", "/revendiquer");
      }
      const token = localStorage.getItem(TOKEN_KEY);
      if (!token) {
        setMessage("");
        setError("Le lien de rattachement est absent. Ouvrez le lien reçu par e-mail.");
        return;
      }
      try {
        const { auth } = getFirebaseClient();
        unsubscribe = onAuthStateChanged(auth, (currentUser) => {
          setUser(currentUser);
          if (currentUser) void claim(currentUser, token);
          else setMessage("Connectez-vous avec l’adresse e-mail destinataire pour rattacher ce colis.");
        });
      } catch {
        setMessage("");
        setError("La connexion n’est pas encore configurée pour cet environnement.");
      }
    })();
    return () => { mounted = false; unsubscribe(); };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setLoading(true); setError(""); setMessage("");
    try {
      const { auth } = getFirebaseClient();
      const token = localStorage.getItem(TOKEN_KEY);
      if (!token) throw new Error("CLAIM_TOKEN_MISSING");
      await sendSignInLinkToEmail(auth, email.trim(), {
        url: window.location.origin + "/connexion/terminer",
        handleCodeInApp: true,
      });
      localStorage.setItem("haipacEmailForSignIn", email.trim());
      setMessage("Lien de connexion envoyé. Ouvrez-le sur cet appareil pour terminer le rattachement.");
    } catch {
      setError("Impossible d’envoyer le lien. Vérifiez l’adresse destinataire et réessayez.");
    } finally { setLoading(false); }
  }

  return (
    <main className="auth-page">
      <Link className="auth-back" href="/">← Retour à l’accueil</Link>
      <section className="auth-card" aria-labelledby="claim-title">
        <Link className="brand auth-brand" href="/" aria-label="HAIPAC Logistics, accueil"><span className="brand-mark" aria-hidden="true">H</span><span className="brand-copy"><strong>HAIPAC</strong><span>LOGISTICS</span></span></Link>
        <span className="section-kicker">RATTACHER UN COLIS</span>
        <h1 id="claim-title">Votre suivi,<br />dans votre espace.</h1>
        <p className="auth-description">Pour protéger les informations du destinataire, connectez-vous avec l’adresse e-mail à laquelle le lien sécurisé a été envoyé.</p>
        {!user ? <form className="auth-form" onSubmit={submit}><label htmlFor="claim-email">Adresse e-mail destinataire</label><input id="claim-email" type="email" autoComplete="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} /><button className="button button-primary" type="submit" disabled={loading}>{loading ? "Envoi…" : "Recevoir mon lien de connexion"}</button></form> : null}
        <p className="auth-status" role="status" aria-live="polite">{message || error}</p>
        {error ? <Link className="text-link" href="/connexion">Ouvrir mon espace →</Link> : null}
      </section>
    </main>
  );
}
