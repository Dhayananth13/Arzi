import { useEffect, useRef, useState } from 'react';
import { Mic, Play } from 'lucide-react';
import { ASSETS } from '../assets';

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const handler = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  return reduced;
}

type AssetManifest = Record<string, string>;

let cachedManifest: AssetManifest | null = null;
let manifestInFlight: Promise<AssetManifest> | null = null;

function fetchAssetManifestOnce(): Promise<AssetManifest> {
  if (cachedManifest) return Promise.resolve(cachedManifest);
  if (!manifestInFlight) {
    manifestInFlight = fetch('/api/assets-manifest')
      .then((res) => (res.ok ? res.json() : { assets: {} }))
      .then((data: { assets?: AssetManifest }) => {
        cachedManifest = data?.assets && typeof data.assets === 'object' ? data.assets : {};
        return cachedManifest;
      })
      .catch(() => {
        manifestInFlight = null;
        return {};
      });
  }
  return manifestInFlight;
}

function useAssetManifest(): AssetManifest {
  const [manifest, setManifest] = useState<AssetManifest>(() => cachedManifest || {});

  useEffect(() => {
    let active = true;
    fetchAssetManifestOnce().then((next) => {
      if (active) setManifest(next);
    });
    return () => {
      active = false;
    };
  }, []);

  return manifest;
}

function hasAsset(
  manifest: AssetManifest,
  url: string,
  expectedContentTypePrefix: 'video/' | 'image/'
): boolean {
  const mime = manifest[url];
  return typeof mime === 'string' && mime.startsWith(expectedContentTypePrefix);
}

function useNearViewport(
  ref: React.RefObject<Element | null>,
  enabled: boolean,
  rootMargin = '250px'
): boolean {
  const [isNear, setIsNear] = useState(!enabled);

  useEffect(() => {
    if (!enabled || isNear) return;
    const node = ref.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setIsNear(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setIsNear(true);
          observer.disconnect();
        }
      },
      { rootMargin }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [enabled, isNear, ref, rootMargin]);

  return isNear;
}

interface AssetImageProps {
  src: string;
  alt: string;
  className?: string;
  lazy?: boolean;
  fallbackTitle: string;
}

function AssetImage({
  src,
  alt,
  className = '',
  lazy = true,
  fallbackTitle,
}: AssetImageProps) {
  const [failed, setFailed] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const shouldLoad = useNearViewport(containerRef, lazy, '300px');

  if (failed) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#F54D34]/15 to-[#1d2a4d]/10 p-6 text-center">
        <span className="font-heading text-sm font-bold text-[#1d2a4d]">
          {fallbackTitle}
        </span>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="h-full w-full">
      {shouldLoad ? (
        <img
          src={src}
          alt={alt}
          loading={lazy ? 'lazy' : 'eager'}
          decoding="async"
          fetchPriority={lazy ? 'low' : 'high'}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className={className}
        />
      ) : (
        <div
          aria-hidden="true"
          className="h-full w-full animate-pulse bg-[#1d2a4d]/5"
        />
      )}
    </div>
  );
}

interface LazyBackgroundVideoProps {
  src: string;
  className: string;
}

function LazyBackgroundVideo({ src, className }: LazyBackgroundVideoProps) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const isNear = useNearViewport(wrapperRef, true, '200px');

  return (
    <div ref={wrapperRef} aria-hidden="true" className="pointer-events-none absolute inset-0">
      {isNear && (
        <video
          src={src}
          muted
          autoPlay
          loop
          playsInline
          preload="none"
          aria-hidden="true"
          className={className}
        />
      )}
    </div>
  );
}

interface HeroShowcaseProps {
  onStartSpeaking: () => void;
  onRunDemo: () => void;
}

export function HeroShowcase({
  onStartSpeaking,
  onRunDemo,
}: HeroShowcaseProps) {
  const reducedMotion = usePrefersReducedMotion();
  const manifest = useAssetManifest();
  const hasHeroVideo = hasAsset(manifest, ASSETS.heroLoopVideo, 'video/');
  const hasPosterWebp = hasAsset(manifest, ASSETS.heroLoopPosterWebp, 'image/');
  const hasHeroWebp = hasAsset(manifest, ASSETS.heroPersonWebp, 'image/');

  const posterSrc = hasPosterWebp
    ? ASSETS.heroLoopPosterWebp
    : ASSETS.heroLoopPosterJpg;
  const heroStillSrc = hasHeroWebp
    ? ASSETS.heroPersonWebp
    : ASSETS.heroPersonJpg;

  return (
    <section
      aria-label="Arzi introduction"
      className="no-print mb-6 overflow-hidden rounded-2xl bg-[#F54D34] text-white shadow-md"
    >
      <div className="grid grid-cols-1 items-stretch lg:grid-cols-12">
        <div className="flex flex-col justify-center p-6 sm:p-8 lg:col-span-7 lg:px-10 lg:py-8">
          <p className="text-xs font-bold uppercase tracking-widest text-white/85">
            Voice-First Civic Petition Writer · India
          </p>
          <h2 className="font-heading mt-2.5 text-4xl font-bold tracking-tight text-white sm:text-5xl">
            Bolo.
          </h2>
          <p className="mt-1.5 text-xl font-semibold text-white/95 sm:text-2xl">
            बोलिए, अर्ज़ी हम लिखेंगे · Speak it. We&apos;ll write it.
          </p>
          <p className="mt-3 max-w-xl text-base leading-relaxed text-white/90">
            Speak your pension, ration card, land, or RTI problem out loud in any Indian language. Arzi asks only for missing details by voice, writes a formal letter to the right office, and reads it back before you sign.
          </p>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onStartSpeaking}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-[#111318] px-6 py-3 text-sm font-bold text-white shadow-sm transition-transform active:scale-[0.98] hover:bg-black whitespace-nowrap"
            >
              <Mic className="h-4 w-4 text-[#F54D34]" aria-hidden="true" />
              <span>Start speaking</span>
            </button>

            <button
              type="button"
              onClick={onRunDemo}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-full border-2 border-white/85 bg-transparent px-6 py-3 text-sm font-bold text-white transition-colors hover:bg-white/15 whitespace-nowrap"
            >
              <Play className="h-4 w-4 fill-current" aria-hidden="true" />
              <span>Watch the demo</span>
            </button>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 border-t border-white/20 pt-4 text-xs font-semibold text-white/95 sm:text-sm">
            <span>Any Indian language</span>
            <span aria-hidden="true" className="text-white/55">·</span>
            <span>Reads it back before you sign</span>
            <span aria-hidden="true" className="text-white/55">·</span>
            <span>Never invents facts</span>
          </div>
        </div>

        <div className="relative h-[240px] overflow-hidden bg-[#F54D34] sm:h-[280px] lg:col-span-5 lg:h-auto lg:min-h-[320px]">
          <div className="h-full w-full overflow-hidden lg:absolute lg:inset-0">
            {hasHeroVideo && !reducedMotion ? (
              <video
                src={ASSETS.heroLoopVideo}
                poster={posterSrc}
                muted
                autoPlay
                loop
                playsInline
                preload="metadata"
                aria-label="Kamla speaking her civic problem into a smartphone"
                className="h-full w-full object-cover object-[center_18%] sm:object-[center_14%] lg:object-[center_18%]"
              />
            ) : (
              <AssetImage
                src={hasHeroVideo && reducedMotion ? posterSrc : heroStillSrc}
                alt="Kamla, a 68-year-old villager from Bihar, speaking her petition into a smartphone"
                lazy={false}
                fallbackTitle="Kamla speaking into her phone"
                className="h-full w-full object-cover object-[center_18%] sm:object-[center_14%] lg:object-[center_18%]"
              />
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

interface StorySectionsProps {
  onStartSpeaking: () => void;
  onRunDemo: () => void;
}

export function StorySections({
  onStartSpeaking,
  onRunDemo,
}: StorySectionsProps) {
  const reducedMotion = usePrefersReducedMotion();
  const manifest = useAssetManifest();
  const hasSpeakWebp = hasAsset(manifest, ASSETS.stepSpeakWebp, 'image/');
  const hasAnswerWebp = hasAsset(manifest, ASSETS.stepAnswerWebp, 'image/');
  const hasSignWebp = hasAsset(manifest, ASSETS.stepSignWebp, 'image/');
  const hasTodayWebp = hasAsset(manifest, ASSETS.whyTodayWebp, 'image/');
  const hasImpactWebp = hasAsset(manifest, ASSETS.impactCscWebp, 'image/');
  const hasWisprVideo = hasAsset(manifest, ASSETS.wisprWavesVideo, 'video/');
  const hasCtaVideo = hasAsset(manifest, ASSETS.ctaWavesVideo, 'video/');

  const steps = [
    {
      num: '01',
      title: 'Speak in your language',
      body: 'Tap the red microphone and explain the problem naturally—even with pauses, self-corrections, or mixed Hindi and English.',
      img: hasSpeakWebp ? ASSETS.stepSpeakWebp : ASSETS.stepSpeakJpg,
      alt: 'Close-up of Kamla holding a smartphone near her lips as she speaks',
    },
    {
      num: '02',
      title: 'Answer 1–2 short questions',
      body: 'Arzi identifies the government office, asks only for missing essentials like a scheme ID or month, and speaks every reply aloud.',
      img: hasAnswerWebp ? ASSETS.stepAnswerWebp : ASSETS.stepAnswerJpg,
      alt: 'Kamla listening attentively to Arzi speaking questions on her phone',
    },
    {
      num: '03',
      title: 'Verify, print, or fix by voice',
      body: 'Hear a plain-language summary of the formal petition. Tap any bracketed blank to fill it by voice, then download PDF or share on WhatsApp.',
      img: hasSignWebp ? ASSETS.stepSignWebp : ASSETS.stepSignJpg,
      alt: 'Kamla pressing her inked thumb onto the signature line of a printed application',
    },
  ];

  return (
    <div className="no-print mt-10 space-y-8">
      {/* How it works — 3 steps */}
      <section aria-label="How Arzi works">
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-heading text-2xl font-bold text-[#1d2a4d] sm:text-3xl">
            How it works
          </h2>
          <p className="text-sm font-medium text-[#1d2a4d]/75">
            No typing required at any step
          </p>
        </div>
        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          {steps.map((step) => (
            <article
              key={step.num}
              className="flex flex-col overflow-hidden rounded-2xl border-2 border-[#1d2a4d]/15 bg-[#fffdf8] shadow-sm"
            >
              <div className="aspect-square w-full overflow-hidden bg-[#EDEDED]">
                <AssetImage
                  src={step.img}
                  alt={step.alt}
                  fallbackTitle={step.title}
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="flex flex-1 flex-col p-5">
                <span className="font-heading text-xs font-bold uppercase tracking-widest text-[#b3261e]">
                  Step {step.num}
                </span>
                <h3 className="font-heading mt-1 text-xl font-bold text-[#1d2a4d]">
                  {step.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#1d2a4d]/80">
                  {step.body}
                </p>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Why voice & Impact */}
      <section
        aria-label="Why voice and community impact"
        className="grid grid-cols-1 gap-6 lg:grid-cols-2"
      >
        <article className="flex flex-col overflow-hidden rounded-2xl border-2 border-[#1d2a4d]/15 bg-[#fffdf8] shadow-sm">
          {hasTodayWebp && (
            <div className="aspect-[4/3] w-full overflow-hidden bg-[#f6f1e7]">
              <AssetImage
                src={ASSETS.whyTodayWebp}
                alt="Citizens waiting in a rural petition-writer queue outside a government office"
                fallbackTitle="Why voice matters today"
                className="h-full w-full object-cover"
              />
            </div>
          )}
          <div className="flex flex-1 flex-col justify-between p-6">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-[#b3261e]">
                Today · The Paper Barrier
              </div>
              <h3 className="font-heading mt-1.5 text-xl font-bold text-[#1d2a4d]">
                Why voice comes first
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#1d2a4d]/80">
                In India, citizens claim pensions, ration cards, land records, and RTI disclosures in writing. Millions can explain their issue clearly out loud, yet pay middlemen or give up because they cannot format an official letter.
              </p>
            </div>
            <dl className="mt-5 grid grid-cols-3 gap-2 border-t border-[#1d2a4d]/10 pt-4 text-center sm:gap-3">
              <div className="min-w-0 rounded-xl bg-[#f6f1e7] p-2 sm:p-2.5">
                <dt className="text-[11px] font-bold uppercase leading-tight text-[#1d2a4d]/70">
                  Non-literate adults
                </dt>
                <dd className="font-heading mt-0.5 text-base font-bold tabular-nums text-[#1d2a4d] sm:text-lg">
                  ~18 Cr
                </dd>
              </div>
              <div className="min-w-0 rounded-xl bg-[#f6f1e7] p-2 sm:p-2.5">
                <dt className="text-[11px] font-bold uppercase leading-tight text-[#1d2a4d]/70">
                  Social pensioners
                </dt>
                <dd className="font-heading mt-0.5 text-base font-bold tabular-nums text-[#1d2a4d] sm:text-lg">
                  ~9 Cr
                </dd>
              </div>
              <div className="min-w-0 rounded-xl bg-[#f6f1e7] p-2 sm:p-2.5">
                <dt className="text-[11px] font-bold uppercase leading-tight text-[#1d2a4d]/70">
                  CPGRAMS / yr
                </dt>
                <dd className="font-heading mt-0.5 text-base font-bold tabular-nums text-[#1d2a4d] sm:text-lg">
                  27 Lakh
                </dd>
              </div>
            </dl>
          </div>
        </article>

        <article className="flex flex-col overflow-hidden rounded-2xl border-2 border-[#1d2a4d]/15 bg-[#fffdf8] shadow-sm">
          {hasImpactWebp && (
            <div className="aspect-video w-full overflow-hidden bg-[#f6f1e7]">
              <AssetImage
                src={ASSETS.impactCscWebp}
                alt="A rural Common Service Centre operator assisting Kamla with her printed petition"
                fallbackTitle="Common Service Centre impact"
                className="h-full w-full object-cover"
              />
            </div>
          )}
          <div className="flex flex-1 flex-col justify-between p-6">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-[#166534]">
                Impact · Built for Rural India
              </div>
              <h3 className="font-heading mt-1.5 text-xl font-bold text-[#1d2a4d]">
                Ready for phones and Common Service Centres
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#1d2a4d]/80">
                Built with oversized touch targets for affordable Android phones and village Common Service Centres (CSCs). Every letter leaves unknown fields as clear bracketed blanks rather than inventing facts, and never requests full Aadhaar, card, or bank account numbers.
              </p>
            </div>
            <div className="mt-5 grid grid-cols-2 gap-3 border-t border-[#1d2a4d]/10 pt-4 text-sm">
              <div className="rounded-xl bg-[#f6f1e7] px-3.5 py-2.5 font-semibold text-[#1d2a4d]">
                12 Indian civic petition types
              </div>
              <div className="rounded-xl bg-[#f6f1e7] px-3.5 py-2.5 font-semibold text-[#1d2a4d]">
                6 languages + Hinglish mixing
              </div>
            </div>
          </div>
        </article>
      </section>

      {/* Dark Wispr Flow Section */}
      <section
        aria-label="Built by voice with Wispr Flow"
        className="relative overflow-hidden rounded-2xl bg-[#0D0607] p-6 text-white shadow-md sm:p-10"
      >
        {hasWisprVideo && !reducedMotion ? (
          <LazyBackgroundVideo
            src={ASSETS.wisprWavesVideo}
            className="h-full w-full object-cover opacity-50"
          />
        ) : (
          <svg
            aria-hidden="true"
            viewBox="0 0 1200 320"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 h-full w-full opacity-35"
          >
            <path
              d="M0,160 L80,110 L130,215 L180,95 L230,220 L290,130 L360,175 L460,152 L600,160 L1200,160"
              fill="none"
              stroke="#F54D34"
              strokeWidth="4"
            />
            <line x1="620" y1="120" x2="1160" y2="120" stroke="#ffffff" strokeOpacity="0.45" strokeWidth="2" />
            <line x1="620" y1="160" x2="1160" y2="160" stroke="#ffffff" strokeOpacity="0.65" strokeWidth="2" />
            <line x1="620" y1="200" x2="1080" y2="200" stroke="#ffffff" strokeOpacity="0.45" strokeWidth="2" />
          </svg>
        )}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[#0D0607]/75 via-[#0D0607]/55 to-[#0D0607]/80"
        />

        <div className="relative z-10">
          <div className="text-xs font-bold uppercase tracking-widest text-[#F54D34]">
            Voice-Built &amp; Flow-Ready
          </div>
          <h2 className="font-heading mt-2 text-2xl font-bold text-white sm:text-3xl">
            Built by voice with Wispr Flow.
          </h2>

          <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2">
            <div className="rounded-xl border border-white/15 bg-white/5 p-5 backdrop-blur-xs">
              <h3 className="font-heading text-lg font-bold text-white">
                How we built it
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-white/85">
                The whole product was built by speaking to our tools with Wispr Flow — prompts, code, system instructions, and copy — not typing.
              </p>
            </div>

            <div className="rounded-xl border border-white/15 bg-white/5 p-5 backdrop-blur-xs">
              <h3 className="font-heading text-lg font-bold text-white">
                Flow-ready for helpers
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-white/85">
                CSC operators, volunteers, and family members with Flow on Mac, Windows, iPhone, or Android can dictate into any Arzi field and edit the letter by voice.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Final CTA Section */}
      <section
        aria-label="Try Arzi now"
        className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#D52515] to-[#F54D34] p-6 text-white shadow-md sm:p-10"
      >
        {hasCtaVideo && !reducedMotion && (
          <LazyBackgroundVideo
            src={ASSETS.ctaWavesVideo}
            className="h-full w-full object-cover"
          />
        )}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-black/20"
        />

        <div className="relative z-10 flex flex-col items-start justify-between gap-5 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-heading text-2xl font-bold text-white sm:text-3xl">
              Speak your application in under two minutes
            </h2>
            <p className="mt-1.5 text-base text-white/90">
              Works live in any language. Try the scripted Hindi demo if you&apos;re offline.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 sm:shrink-0">
            <button
              type="button"
              onClick={onStartSpeaking}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-[#1d2a4d] shadow-sm hover:bg-[#fff6f4] whitespace-nowrap"
            >
              <Mic className="h-4 w-4 text-[#b3261e]" aria-hidden="true" />
              <span>Open voice workspace</span>
            </button>
            <button
              type="button"
              onClick={onRunDemo}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border-2 border-white bg-black/20 px-5 py-3 text-sm font-bold text-white hover:bg-black/30 whitespace-nowrap"
            >
              <Play className="h-4 w-4 fill-current" aria-hidden="true" />
              <span>Run Demo</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
