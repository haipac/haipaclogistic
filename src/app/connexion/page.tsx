"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { sendSignInLinkToEmail } from "firebase/auth";
import { getFirebaseClient } from "@/lib/firebase/client";

export default function SignInPage() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setError("");
    setLoading(true);
    try {
      const { auth } = getFirebaseClient();
      const actionCodeSettings = {
        url: window.location.origin + "/connexion/terminer",
        handleCodeInApp: true,
      };
      await sendSignInLinkToEmail(auth, email.trim(), actionCodeSettings);
      window.localStorage.setItem("haipacEmailForSignIn", email.trim());
      setMessage("Le lien de connexion a été envoyé. Consultez votre boîte e-mail.");
    } catch (cause) {
      const code = cause instanceof Error ? cause.message : "";
      if (code === "FIREBASE_CLIENT_CONFIG_MISSING") {
        setError("La connexion n’est pas encore configurée pour cet environnement.");
      } else {
        setError("Impossible d’envoyer le lien. Vérifiez l’adresse et réessayez.");
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="auth-page">
      <Link className="auth-back" href="/">← Retour à l’accueil</Link>
      <section className="auth-card" aria-labelledby="signin-title">
        <Link className="brand auth-brand" href="/" aria-label="HAIPAC Logistics, accueil">
          <span className="brand-mark" aria-hidden="true">H</span>
          <span className="brand-copy"><strong>HAIPAC</strong><span>LOGISTICS</span></span>
        </Link>
        <span className="section-kicker">VOTRE ESPACE CLIENT</span>
        <h1 id="signin-title">Connectez-vous<br />en toute simplicité.</h1>
        <p className="auth-description">
          Nous vous envoyons un lien de connexion à usage unique. Votre adresse
          e-mail n’est pas ajoutée au lien.
        </p>
        <form className="auth-form" onSubmit={submit}>
          <label htmlFor="signin-email">Adresse e-mail</label>
          <input
            id="signin-email"
            type="email"
            autoComplete="email"
            required
            maxLength={254}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="vous@exemple.com"
          />
          <button className="button button-primary" type="submit" disabled={loading}>
            {loading ? "Envoi en cours…" : "Recevoir mon lien"}
          </button>
        </form>
        <p className="auth-status" role="status" aria-live="polite">{message || error}</p>
        <p className="auth-footnote">Vous avez acheté sur Smart Cut ? Vous pourrez réclamer votre suivi après connexion.</p>
      </section>
    </main>
  );
}
