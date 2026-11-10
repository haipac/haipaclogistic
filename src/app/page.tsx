import { Suspense } from "react";
import Link from "next/link";
import CopyrightYear from "@/components/copyright-year";
import TrackingLookup from "@/components/tracking-lookup";

export default function Home() {
  return (
    <main id="top" className="site-shell">
      <a className="skip-link" href="#main-content">Aller au contenu</a>
      <header className="site-header">
        <div className="header-inner">
          <Link className="brand" href="/" aria-label="HAIPAC Logistics, accueil">
            <span className="brand-mark" aria-hidden="true">H</span>
            <span className="brand-copy"><strong>HAIPAC</strong><span>LOGISTICS</span></span>
          </Link>
          <nav className="primary-nav" aria-label="Navigation principale">
            <a href="#services">Nos services</a>
            <a href="#parcours">Comment ça marche</a>
            <a href="#suivi">Suivre un colis</a>
          </nav>
          <Link className="button button-dark" href="/connexion">Mon espace ↗</Link>
        </div>
      </header>
      <section id="main-content" className="hero-section" tabIndex={-1}>
        <div className="page-container hero-grid">
          <div className="hero-copy">
            <span className="eyebrow"><i /> La logistique, en toute clarté</span>
            <h1>Chaque colis<br /><span>mérite un suivi.</span></h1>
            <p>HAIPAC accompagne vos livraisons avec des étapes visibles et une remise confirmée. La couverture et les informations du colis sont vérifiées avant chaque devis.</p>
            <div className="hero-actions">
              <Link className="button button-primary" href="/connexion">Accéder à mon espace →</Link>
              <a className="text-link" href="#suivi">Suivre un colis ↓</a>
            </div>
          </div>
          <div className="hero-visual">
            <span className="visual-label">Aperçu du parcours</span>
            <div className="tracking-preview">
              <span className="preview-tag">UN SUIVI PAR COLIS</span>
              <h2>Vos étapes, au même endroit</h2>
              <ol><li>Enregistré</li><li>En parcours</li><li>Remis</li></ol>
            </div>
            <span className="visual-caption">Illustration — aucun envoi réel affiché</span>
          </div>
        </div>
      </section>
      <section id="services" className="section service-section">
        <div className="page-container">
          <span className="section-kicker">UNE COUVERTURE ADAPTÉE</span>
          <h2>La bonne information avant chaque départ.</h2>
          <div className="service-grid">
            <article className="service-card"><span>01</span><h3>Même commune</h3><p>La couverture locale est vérifiée avant devis.</p></article>
            <article className="service-card"><span>02</span><h3>Même département</h3><p>Les communes actives sont contrôlées avant devis.</p></article>
            <article className="service-card"><span>03</span><h3>Entre départements</h3><p>Les zones nationales sont vérifiées avant devis.</p></article>
          </div>
        </div>
      </section>
      <section id="parcours" className="section journey-section">
        <div className="page-container journey-layout">
          <div><span className="section-kicker">SIMPLE À SUIVRE</span><h2>Du premier scan à la remise.</h2><p>Votre compte rassemble les informations utiles et l’historique des colis qui vous sont destinés.</p></div>
          <ol className="journey-list">
            <li><strong>Le colis est enregistré</strong><span>Un suivi dédié est créé pour chaque colis.</span></li>
            <li><strong>Le parcours est mis à jour</strong><span>Les événements sont ajoutés au fil du traitement.</span></li>
            <li><strong>La remise est confirmée</strong><span>Un code confirme la livraison au destinataire.</span></li>
          </ol>
        </div>
      </section>
      <section id="suivi" className="tracking-section">
        <div className="page-container tracking-layout">
          <div><span className="section-kicker section-kicker-light">SUIVI DE COLIS</span><h2>Votre numéro.<br />Votre prochaine étape.</h2><p>Consultez les informations disponibles avec votre numéro HPL.</p></div>
          <TrackingLookup />
        </div>
      </section>
      <footer className="site-footer">
        <div className="page-container footer-main"><strong>HAIPAC LOGISTICS</strong><span>Le suivi de vos colis, avec plus de clarté à chaque étape.</span><a href="#top">Retour en haut ↑</a></div>
        <div className="page-container footer-bottom"><Suspense fallback={<span>© HAIPAC Logistics</span>}><CopyrightYear /></Suspense><span><Link href="/conditions">Conditions</Link> · <Link href="/confidentialite">Confidentialité</Link> · <a href="mailto:haipaclogistics@gmail.com">Nous contacter</a></span></div>
      </footer>
    </main>
  );
}
