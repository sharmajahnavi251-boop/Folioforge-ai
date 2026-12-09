import { sanitizeExternalUrl, type PortfolioData } from '../types/portfolio';

function setMetaTag(selector: string, attr: 'name' | 'property', key: string, content: string): void {
  if (typeof document === 'undefined') return;
  let el = document.head.querySelector<HTMLMetaElement>(selector);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function setCanonicalLink(href: string): void {
  if (typeof document === 'undefined') return;
  let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', href);
}

function setStructuredDataJsonLd(payload: Record<string, unknown> | null): void {
  if (typeof document === 'undefined') return;
  const existing = document.getElementById('folioforge-jsonld');
  if (!payload) {
    existing?.remove();
    return;
  }
  const script = (existing as HTMLScriptElement | null) || document.createElement('script');
  script.id = 'folioforge-jsonld';
  script.type = 'application/ld+json';
  script.textContent = JSON.stringify(payload);
  if (!existing) {
    document.head.appendChild(script);
  }
}

export function applyRouteSeo(params: {
  mode: 'landing' | 'studio' | 'public' | 'notfound';
  portfolio?: PortfolioData | null;
  isTailored?: boolean;
  opportunityTitle?: string;
}): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;

  const origin = window.location.origin;

  if (params.mode === 'public' && params.portfolio) {
    const p = params.portfolio;
    const roleSuffix = p.profile.headline ? ` — ${p.profile.headline}` : '';
    const title = params.isTailored && params.opportunityTitle
      ? `${p.profile.fullName} · ${params.opportunityTitle} | FolioForge AI`
      : `${p.profile.fullName}${roleSuffix} | FolioForge AI`;
    const description =
      (p.profile.tagline || p.profile.bio || `${p.profile.fullName} freelancer portfolio on FolioForge AI`).slice(0, 160);
    const canonical = `${origin}/p/${encodeURIComponent(p.slug)}`;
    const imageCandidate =
      p.profile.avatarUrl || p.projects.find((pr) => Boolean(pr.coverImage))?.coverImage || '';
    const safeImage = sanitizeExternalUrl(imageCandidate);
    const absoluteImage = safeImage.startsWith('/') ? `${origin}${safeImage}` : safeImage;

    document.title = title;
    setCanonicalLink(canonical);
    setMetaTag('meta[name="description"]', 'name', 'description', description);
    setMetaTag('meta[property="og:title"]', 'property', 'og:title', title);
    setMetaTag('meta[property="og:description"]', 'property', 'og:description', description);
    setMetaTag('meta[property="og:url"]', 'property', 'og:url', canonical);
    setMetaTag('meta[property="og:type"]', 'property', 'og:type', 'profile');
    if (absoluteImage) {
      setMetaTag('meta[property="og:image"]', 'property', 'og:image', absoluteImage);
      setMetaTag('meta[name="twitter:image"]', 'name', 'twitter:image', absoluteImage);
    }
    setMetaTag('meta[name="twitter:card"]', 'name', 'twitter:card', 'summary_large_image');
    setMetaTag('meta[name="twitter:title"]', 'name', 'twitter:title', title);
    setMetaTag('meta[name="twitter:description"]', 'name', 'twitter:description', description);

    const sameAs = [
      sanitizeExternalUrl(p.contact.website),
      sanitizeExternalUrl(p.contact.github),
      sanitizeExternalUrl(p.contact.linkedin),
      sanitizeExternalUrl(p.contact.dribbble),
      sanitizeExternalUrl(p.contact.twitter),
    ].filter((u) => u.startsWith('http'));

    setStructuredDataJsonLd({
      '@context': 'https://schema.org',
      '@type': 'Person',
      name: p.profile.fullName,
      jobTitle: p.profile.headline || undefined,
      description,
      url: canonical,
      ...(absoluteImage ? { image: absoluteImage } : {}),
      ...(sameAs.length > 0 ? { sameAs } : {}),
    });
    return;
  }

  if (params.mode === 'studio') {
    const title = 'Studio Workspace | FolioForge AI';
    const desc =
      'Build, map skill evidence, analyze public GitHub repositories, adapt to client briefs, and publish your portfolio snapshot.';
    document.title = title;
    setCanonicalLink(`${origin}/studio`);
    setMetaTag('meta[name="description"]', 'name', 'description', desc);
    setMetaTag('meta[property="og:title"]', 'property', 'og:title', title);
    setMetaTag('meta[property="og:description"]', 'property', 'og:description', desc);
    setMetaTag('meta[property="og:url"]', 'property', 'og:url', `${origin}/studio`);
    setMetaTag('meta[property="og:type"]', 'property', 'og:type', 'website');
    setStructuredDataJsonLd(null);
    return;
  }

  if (params.mode === 'notfound') {
    document.title = 'Portfolio Not Found | FolioForge AI';
    setMetaTag(
      'meta[name="description"]',
      'name',
      'description',
      'This portfolio link is unpublished or does not exist.',
    );
    setStructuredDataJsonLd(null);
    return;
  }

  const defaultTitle = 'FolioForge AI — Evidence-Backed Freelancer Portfolio Builder';
  const defaultDesc =
    'Turn skills, real project deliverables, and public GitHub evidence into a tailored, client-ready portfolio with AI tools.';
  document.title = defaultTitle;
  setCanonicalLink(origin);
  setMetaTag('meta[name="description"]', 'name', 'description', defaultDesc);
  setMetaTag('meta[property="og:title"]', 'property', 'og:title', defaultTitle);
  setMetaTag('meta[property="og:description"]', 'property', 'og:description', defaultDesc);
  setMetaTag('meta[property="og:url"]', 'property', 'og:url', origin);
  setMetaTag('meta[property="og:type"]', 'property', 'og:type', 'website');
  setStructuredDataJsonLd({
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: 'FolioForge AI',
    applicationCategory: 'BusinessApplication',
    description: defaultDesc,
    url: origin,
  });
}
