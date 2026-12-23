import type { Faq } from '@/content/marketing';
import { CREDITS, PRICE } from '@/content/pricing';
import { absoluteUrl, SITE } from '@/lib/site';

const ORGANISATION_ID = `${SITE.url}/#organization`;
const WEBSITE_ID = `${SITE.url}/#website`;

// Only profiles that really exist (Product Hunt goes in SITE.profiles once it does).
const SAME_AS = [
  SITE.chromeExtensionUrl,
  ...SITE.profiles.map((profile) => profile.url),
  'https://github.com/gaurav-sunthwal/Rolesetu',
];

export function organisationData() {
  return {
    '@type': 'Organization',
    '@id': ORGANISATION_ID,
    name: SITE.name,
    alternateName: ['Rolesetu', 'Role Setu', 'Sunthwal Technologies', 'RoleSetu AI'],
    url: SITE.url,
    logo: absoluteUrl('/icon.png'),
    description: SITE.description,
    sameAs: SAME_AS,
    founder: {
      '@type': 'Person',
      name: 'Gaurav Sunthwal',
      url: 'https://github.com/gaurav-sunthwal',
    },
  };
}

export function websiteData() {
  return {
    '@type': 'WebSite',
    '@id': WEBSITE_ID,
    name: SITE.name,
    alternateName: ['Rolesetu', 'Role Setu', 'RoleSetu Extension', SITE.tagline],
    url: SITE.url,
    description: SITE.description,
    inLanguage: 'en',
    sameAs: SAME_AS,
    publisher: { '@id': ORGANISATION_ID },
  };
}

export function applicationData(features: string[]) {
  return {
    '@type': 'SoftwareApplication',
    '@id': `${SITE.url}/#application`,
    name: SITE.name,
    alternateName: [
      'Rolesetu',
      'Role Setu',
      'RoleSetu Chrome Extension',
      'RoleSetu Job Match Score & Autofill',
      'RoleSetu AI',
    ],
    url: SITE.url,
    description: SITE.description,
    applicationCategory: 'BusinessApplication',
    applicationSubCategory: 'Job Search & Resume Optimization',
    operatingSystem: 'Web, Chrome',
    // The published extension's version (extension/package.json). Bump it with each release.
    softwareVersion: '1.5.2',
    installUrl: SITE.chromeExtensionUrl,
    downloadUrl: SITE.chromeExtensionUrl,
    sameAs: SAME_AS,
    featureList: features,
    isAccessibleForFree: true,
    offers: [
      {
        '@type': 'Offer',
        name: 'Free',
        description: `Unlimited job checks, autofill, tailored resumes and tracking, with ${CREDITS.free} AI credits a month.`,
        price: '0',
        priceCurrency: 'INR',
      },
      {
        '@type': 'Offer',
        name: 'Pro',
        description: `Everything in Free with ${CREDITS.pro} AI credits a month.`,
        price: String(PRICE.pro),
        priceCurrency: 'INR',
        priceSpecification: {
          '@type': 'UnitPriceSpecification',
          price: String(PRICE.pro),
          priceCurrency: 'INR',
          billingDuration: 'P1M',
          unitText: 'MONTH',
        },
      },
    ],
    publisher: { '@id': ORGANISATION_ID },
    author: {
      '@type': 'Organization',
      name: 'Sunthwal Technologies',
      url: SITE.url,
    },
  };
}

export function faqData(faqs: readonly Faq[]) {
  return {
    '@type': 'FAQPage',
    mainEntity: faqs.map((faq) => ({
      '@type': 'Question',
      name: faq.question,
      acceptedAnswer: { '@type': 'Answer', text: faq.answer },
    })),
  };
}

export function breadcrumbData(trail: { name: string; path: string }[]) {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: trail.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: absoluteUrl(item.path),
    })),
  };
}

export function graph(...nodes: Record<string, unknown>[]) {
  return { '@context': 'https://schema.org', '@graph': nodes };
}
