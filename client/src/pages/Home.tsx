import {
  ArrowDownRight,
  ArrowUpRight,
  Mail,
  Menu,
  MessageCircle,
  Sparkles,
  X,
} from "lucide-react";
import { Fragment, type ReactNode, useEffect, useRef } from "react";
import BrandMark from "@/components/BrandMark";
import MeasurementConsent, { measurementConfigured } from "@/components/MeasurementConsent";
import TradeSignup, { signupEndpoint } from "@/components/TradeSignup";
import { trackEvent } from "@/lib/measurement";

const orderStatus = "We welcome trade enquiries, but are not currently accepting orders, payments or devices.";
const whatsappUrl = "https://wa.me/353899819896";
const whatsappDisplay = "+353 89 981 9896";

type FaqItem = { question: string; answer: ReactNode; text: string };

function tradeFaq(signupOpen: boolean): FaqItem[] {
  const hearFrom = signupOpen
    ? "Join trade updates by confirming your email address, and we’ll tell you first when ordering opens."
    : "Online signup for trade updates is not open yet.";
  return [
    {
      question: "Who should get in touch?",
      text: "Retailers and wholesalers looking to source pre-owned smartphones can contact D8D Tech to discuss their requirements.",
      answer: <>Retailers and wholesalers looking to source pre-owned smartphones can <a href="#contact">contact D8D Tech</a> to discuss their requirements.</>,
    },
    {
      question: "How do I contact D8D Tech?",
      text: `Message us on WhatsApp Business at ${whatsappDisplay} or email info@d8dtech.com. Tell us which models, grades and quantities you’re looking for.`,
      answer: <>Message us on <a href={whatsappUrl}>WhatsApp Business at {whatsappDisplay}</a> or email <a href="mailto:info@d8dtech.com">info@d8dtech.com</a>. Tell us which models, grades and quantities you’re looking for.</>,
    },
    {
      question: "Can I place an order?",
      text: `${orderStatus} We have not published stock, pricing or delivery terms. ${hearFrom}`,
      answer: <>{orderStatus} We have not published stock, pricing or delivery terms. {hearFrom}</>,
    },
    {
      question: "What is your approach to device preparation?",
      text: "We’re developing arrangements for device inspection, function testing, data erasure, condition grading and packaging.",
      answer: <>We’re developing arrangements for device inspection, function testing, data erasure, condition grading and packaging.</>,
    },
    {
      question: "Where is D8D Tech based?",
      text: "D8D Tech is D8D TECH LIMITED, registered in Ireland (company no. 830283), with its registered office in Wicklow.",
      answer: <>D8D Tech is D8D TECH LIMITED, registered in Ireland (company no. 830283), with its registered office in Wicklow.</>,
    },
  ];
}

function TradeActions({ includeSignup = true }: { includeSignup?: boolean }) {
  const showSignup = Boolean(signupEndpoint) && includeSignup;
  return (
    <div className="hero__actions trade-actions">
      {showSignup && <a className="button button--primary" href="#trade-updates">
        Join trade updates <ArrowDownRight size={18} aria-hidden="true" />
      </a>}
      <a className={`button ${signupEndpoint ? "button--outline" : "button--primary"}`} href={whatsappUrl}>
        Chat on WhatsApp <MessageCircle size={18} aria-hidden="true" />
      </a>
    </div>
  );
}

const approach = [
  {
    number: "01",
    title: "Assess with intention",
    text: "We’re defining which functions and condition details buyers need to assess a device.",
  },
  {
    number: "02",
    title: "Prepare with precision",
    text: "Our planned preparation process covers data handling, grading and packaging.",
  },
  {
    number: "03",
    title: "Trade with clarity",
    text: "Tell us which models, grades and quantities would be useful to your business.",
  },
];

function SectionEyebrow({ children }: { children: ReactNode }) {
  return <p className="eyebrow">{children}</p>;
}

export default function Home() {
  const mobileNavigationRef = useRef<HTMLDetailsElement>(null);
  const faq = tradeFaq(Boolean(signupEndpoint));
  const faqJsonLd = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faq.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: { "@type": "Answer", text: item.text },
    })),
  }).replaceAll("<", "\\u003c");

  useEffect(() => {
    if (!("IntersectionObserver" in window) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const targets = Array.from(document.querySelectorAll<HTMLElement>("[data-reveal]"));
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -36px" },
    );

    document.documentElement.classList.add("motion-ready");
    targets.forEach((target) => {
      const delay = target.dataset.revealDelay;
      if (delay) target.style.transitionDelay = `${delay}ms`;
      observer.observe(target);
    });

    return () => {
      observer.disconnect();
      document.documentElement.classList.remove("motion-ready");
    };
  }, []);

  useEffect(() => {
    const placement = (element: Element) =>
      element.closest("header") ? "header" : element.closest("footer") ? "footer" : element.closest("section[id]")?.id ?? "page";
    const onClick = (event: MouseEvent) => {
      const link = (event.target as Element | null)?.closest?.("a");
      const href = link?.getAttribute("href") ?? "";
      if (!link) return;
      if (href.startsWith("https://wa.me/")) trackEvent("whatsapp_click", { placement: placement(link) });
      else if (href.startsWith("mailto:")) trackEvent("email_click", { placement: placement(link) });
      else if (href === "#trade-updates") trackEvent("trade_signup_click", { placement: placement(link) });
    };
    document.addEventListener("click", onClick);

    let observer: IntersectionObserver | undefined;
    if ("IntersectionObserver" in window) {
      observer = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          trackEvent("section_view", { section: (entry.target as HTMLElement).id });
          observer?.unobserve(entry.target);
        });
      }, { threshold: 0.4 });
      document.querySelectorAll("#approach, #audience, #contact, #trade-faq").forEach((section) => observer?.observe(section));
    }
    return () => {
      document.removeEventListener("click", onClick);
      observer?.disconnect();
    };
  }, []);

  const closeMenu = () => {
    if (mobileNavigationRef.current) mobileNavigationRef.current.open = false;
  };

  return (
    <div className="site-shell">
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>

      <header className="site-header">
        <div className="site-header__inner">
          <a className="brand-link" href="#top" aria-label="D8D Tech home">
            <BrandMark className="brand-link__mark" />
          </a>

          <nav className="desktop-nav" aria-label="Primary navigation">
            <a href="#approach">Our standard</a>
            <a href="#trade-faq">Trade FAQ</a>
            <a href="#contact">Contact</a>
          </nav>

          <a className="header-status" href="#contact">
            <span className="status-dot" aria-hidden="true" />
            Get in touch
          </a>

          <details className="mobile-navigation" ref={mobileNavigationRef}>
            <summary className="menu-toggle">
              <span className="sr-only">Navigation menu</span>
              <Menu className="menu-toggle__open" size={22} aria-hidden="true" />
              <X className="menu-toggle__close" size={21} aria-hidden="true" />
            </summary>
            <nav className="mobile-menu" aria-label="Mobile navigation">
              <a href="#approach" onClick={closeMenu}>Our standard</a>
              <a href="#trade-faq" onClick={closeMenu}>Trade FAQ</a>
              <a href="#contact" onClick={closeMenu}>Contact</a>
            </nav>
          </details>
        </div>
      </header>

      <main id="main-content">
        <section id="top" className="hero" aria-labelledby="hero-title">
          <div className="hero__grain" aria-hidden="true" />
          <div className="hero__light hero__light--one" aria-hidden="true" />
          <div className="hero__light hero__light--two" aria-hidden="true" />
          <div className="hero__inner">
            <div className="hero__copy">
              <SectionEyebrow>
                <span className="eyebrow__spark"><Sparkles size={13} strokeWidth={2.25} /></span>
                Retail &amp; wholesale enquiries / Ireland
              </SectionEyebrow>
              <h1 id="hero-title">
                Pre-owned smartphones{" "}
                <em>for the trade.</em>
              </h1>
              <p className="hero__intro">
                Source for a shop or wholesale business? Tell D8D Tech what you’re looking for.
              </p>
              <p className="hero__qualifier">
                {signupEndpoint
                  ? "Ordering isn’t open yet. Join trade updates to hear first when it is, or chat with us now about what you need."
                  : orderStatus}
              </p>
              <TradeActions />
            </div>

            <div className="hero-object" aria-hidden="true" data-reveal data-reveal-delay="150">
              <div className="hero-object__halo" />
              <div className="device-card device-card--back">
                <span className="device-card__ring" />
              </div>
              <div className="device-card device-card--front">
                <div className="device-card__topline" />
                <div className="device-card__screen">
                  <span className="device-card__small">D8D</span>
                  <span className="device-card__eight">8</span>
                  <span className="device-card__small">TECH</span>
                </div>
                <div className="device-card__caption">PRE-OWNED SMARTPHONES / IRELAND</div>
              </div>
              <div className="hero-object__note">
                <span className="hero-object__note-dot" />
                Day Eight Devices
              </div>
            </div>
          </div>
          <div className="hero__footer">
            <a href="#approach" aria-label="Explore the D8D Tech standard">
              <span>Scroll to discover</span><ArrowDownRight size={18} />
            </a>
          </div>
        </section>

        <section id="approach" className="approach section" aria-labelledby="approach-title">
          <div className="section__grid">
            <div className="section-intro" data-reveal>
              <SectionEyebrow>The D8D standard</SectionEyebrow>
              <h2 id="approach-title">What we’re building towards.</h2>
              <p>
                Our sourcing, testing and sales arrangements are in development. Here’s what we want trade buyers to be able to check.
              </p>
              <p className="section-intro__note">
                A premium pre-owned experience starts with the right information, handled with care and presented with purpose.
              </p>
            </div>
            <ol className="approach-list" data-reveal data-reveal-delay="90">
              {approach.map((item) => (
                <li className="approach-card" key={item.number}>
                  <span className="approach-card__number">{item.number}</span>
                  <div>
                    <h3>{item.title}</h3>
                    <p>{item.text}</p>
                  </div>
                  <ArrowUpRight className="approach-card__arrow" size={21} aria-hidden="true" />
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="audience" className="audience section" aria-labelledby="audience-title">
          <div className="audience__grid">
            <div className="audience__heading" data-reveal>
              <SectionEyebrow>Built for partnership</SectionEyebrow>
              <h2 id="audience-title">For retailers and wholesalers who expect more from pre-owned.</h2>
            </div>
            <div className="audience__details" data-reveal data-reveal-delay="90">
              <article>
                <span className="audience__icon audience__icon--circle" aria-hidden="true"><span /></span>
                <h3>Retail partners</h3>
                <p>Let us know which models, conditions and order sizes your customers ask for.</p>
              </article>
              <article>
                <span className="audience__icon audience__icon--bars" aria-hidden="true"><span /><span /><span /></span>
                <h3>Wholesale partners</h3>
                <p>Talk to us about your target grades, quantities and sourcing requirements.</p>
              </article>
            </div>
          </div>
        </section>

        <section id="contact" className="contact section" aria-labelledby="contact-title">
          <div className="contact__inner">
            <div className="contact__heading">
              <SectionEyebrow>Start the conversation</SectionEyebrow>
              <h2 id="contact-title">Let’s talk <em>trade.</em></h2>
              <p>
                Tell us which devices, grades and quantities you’re looking for.
              </p>
              {/* The signup form sits beside this, so only WhatsApp is offered here. */}
              <TradeActions includeSignup={false} />
              <a className="trade-email" href="mailto:info@d8dtech.com"><Mail size={18} aria-hidden="true" /> info@d8dtech.com</a>
            </div>
            <div id="trade-updates"><TradeSignup /></div>
          </div>
        </section>

        <section id="trade-faq" className="trade-faq section" aria-labelledby="trade-faq-title">
          <div className="section__grid">
            <div className="section-intro">
              <SectionEyebrow>Trade FAQ</SectionEyebrow>
              <h2 id="trade-faq-title">Good to know.</h2>
            </div>
            <dl>
              {faq.map((item) => (
                <Fragment key={item.question}>
                  <dt>{item.question}</dt>
                  <dd>{item.answer}</dd>
                </Fragment>
              ))}
            </dl>
            <script
              type="application/ld+json"
              // The markup mirrors the visible FAQ text exactly.
              dangerouslySetInnerHTML={{ __html: faqJsonLd }}
            />
          </div>
        </section>

        <section id="day-eight" className="day-eight day-eight--quiet section" aria-labelledby="day-eight-title">
          <div className="day-eight__orb day-eight__orb--left" aria-hidden="true" />
          <div className="day-eight__orb day-eight__orb--right" aria-hidden="true" />
          <div className="day-eight__grid" data-reveal>
            <div className="day-eight__label">
              <SectionEyebrow>The name, simply</SectionEyebrow>
              <BrandMark compact className="day-eight__symbol" title="D8D symbol" />
            </div>
            <div className="day-eight__copy">
              <h2 id="day-eight-title">A second life for <em>good technology.</em></h2>
              <p>
                <strong>Day Eight Devices</strong> is a simple way of expressing the opportunity in quality pre-owned tech: useful devices can have a valuable next chapter.
              </p>
              <div className="day-eight__rule" />
              <p className="day-eight__small">
                The D–8–D mark expresses that thought with a continuous central loop. It is a quiet detail of the identity, while the work remains focused on better smartphone resale.
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="site-footer__top">
          <a className="footer-brand" href="#top" aria-label="Back to top">
            <BrandMark className="footer-brand__mark" />
          </a>
          <p>Premium pre-owned smartphones. Based in Ireland.</p>
          <a className="footer-top-link" href="#top">Back to top <ArrowUpRight size={16} /></a>
        </div>
        <div className="site-footer__bottom">
          <p>© {new Date().getFullYear()} D8D TECH LIMITED. Registered in Ireland, company no. 830283. Registered office: 83 The Oaks, Keatingstown, Wicklow, A67 EV99.</p>
          <p>Enquiries welcome. Not currently accepting orders.</p>
          {(signupEndpoint || measurementConfigured) && <a className="trade-privacy" href="/privacy.html">Privacy notice</a>}
        </div>
      </footer>
      <MeasurementConsent />
    </div>
  );
}
