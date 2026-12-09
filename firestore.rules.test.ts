import fs from 'node:fs';
import { describe, expect, it } from 'vitest';

const rulesSource = fs.readFileSync('firestore.rules', 'utf8');

describe('Firestore Security Rules (Static & Dirty Dozen Invariants)', () => {
  it('enforces rules_version 2 and default-deny global safety net', () => {
    expect(rulesSource).toContain("rules_version = '2';");
    expect(rulesSource).toContain('match /{document=**}');
    expect(rulesSource).toContain('allow read, write: if false;');
  });

  it('isolates /users/{userId} PII strictly to verified owner with no list access', () => {
    expect(rulesSource).toContain('match /users/{userId}');
    expect(rulesSource).toContain('allow get: if isValidId(userId) && isOwner(userId);');
    expect(rulesSource).toContain('allow list: if false;');
  });

  it('requires verified email on all writes and enforces strict field allowlists', () => {
    expect(rulesSource).toContain('request.auth.token.email_verified == true');
    expect(rulesSource).toContain('data.keys().hasAll(');
    expect(rulesSource).toContain('data.keys().hasOnly(');
    expect(rulesSource).toContain('affectedKeys().hasOnly(');
  });

  it('enforces atomic slug-portfolio transaction pairing with existsAfter/getAfter', () => {
    expect(rulesSource).toContain('existsAfter(/databases/$(database)/documents/portfolios/$(request.auth.uid))');
    expect(rulesSource).toContain('existsAfter(/databases/$(database)/documents/slugs/$(incoming().slug))');
    expect(rulesSource).toContain('getAfter(/databases/$(database)/documents/slugs/$(incoming().slug)).data.ownerId == userId');
  });

  it('isolates private drafts/tailored briefs to owners while exposing only approved published snapshots publicly', () => {
    expect(rulesSource).toContain('match /publishedPortfolios/{slug}');
    expect(rulesSource).toContain(
      '(resource != null && resource.data.published == true && resource.data.approved == true)',
    );
    expect(rulesSource).toContain('allow get: if isValidId(userId) && isOwner(userId);');
    expect(rulesSource).toContain(
      'allow list: if isSignedIn() && resource.data.ownerId == request.auth.uid;',
    );
  });

  it('blocks ID poisoning, oversized strings, and unsafe javascript:/data: URLs', () => {
    expect(rulesSource).toContain("id.matches('^[a-zA-Z0-9_\\\\-]+$')");
    expect(rulesSource).toContain("val.matches('^https?://.*')");
    expect(rulesSource).toContain('data.technologies.size() <= 12');
    expect(rulesSource).toContain('data.bio.size() <= 1500');
    expect(rulesSource).toContain("data.template in ['editorial', 'noir', 'minimal', 'terminal']");
  });

  it('validates skillIds, evidenceImages, and githubEvidence subcollection invariants', () => {
    expect(rulesSource).toContain('match /githubEvidence/{evidenceId}');
    expect(rulesSource).toContain('isValidGithubEvidence(incoming(), userId)');
    expect(rulesSource).toContain('isSafeGithubRepoUrl(data.repoUrl)');
    expect(rulesSource).toContain("val.matches('^https://github\\\\.com/[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+/?$')");
    expect(rulesSource).toContain('data.skillIds.size() <= 25');
    expect(rulesSource).toContain('data.evidenceImages.size() <= 4');
    expect(rulesSource).toContain('data.matchedSkillIds.size() <= 25');
  });

  it('enforces owner approval before publishing tailored portfolios and preserves slug uniqueness', () => {
    expect(rulesSource).toContain('match /tailoredPortfolios/{tailoredId}');
    expect(rulesSource).toContain('isValidTailoredPortfolio(incoming())');
    expect(rulesSource).toContain('(!data.published || data.approved == true)');
    expect(rulesSource).toContain("incoming().targetType == 'tailored'");
    expect(rulesSource).toContain(
      'existsAfter(/databases/$(database)/documents/tailoredPortfolios/$(incoming().portfolioId))',
    );
  });

  it('isolates opportunity analyses to owners and gates analytics & inquiries on active published snapshots', () => {
    expect(rulesSource).toContain('match /opportunities/{opportunityId}');
    expect(rulesSource).toContain('allow get: if isValidId(userId) && isValidId(opportunityId) && isOwner(userId);');
    expect(rulesSource).toContain('match /analyticsEvents/{eventId}');
    expect(rulesSource).toContain('allow list: if isOwner(userId);');
    expect(rulesSource).toContain('isPublishedSnapshotActive(userId, incoming().portfolioSlug)');
    expect(rulesSource).toContain('data.createdAt == request.time;');
    expect(rulesSource).toContain('allow update, delete: if false;');

    expect(rulesSource).toContain('match /inquiries/{inquiryId}');
    expect(rulesSource).toContain('isValidClientInquiry(incoming(), userId)');
    expect(rulesSource).toContain('isValidClientInquiryStatusUpdate(incoming(), existing(), userId)');
    expect(rulesSource).toContain("data.status == 'new'");
  });

  it('secures /mediaAssets with size/mime allowlists and forbids collection listing', () => {
    expect(rulesSource).toContain('match /mediaAssets/{assetId}');
    expect(rulesSource).toContain('isValidMediaAsset(incoming(), userId)');
    expect(rulesSource).toContain("data.mimeType in ['image/jpeg', 'image/webp', 'image/png']");
    expect(rulesSource).toContain('data.dataBase64.size() <= 280000');
    expect(rulesSource).toContain('allow list: if false;');
  });

  it('validates all evidenceImages indices, blocks asset path traversal, and enforces slug published parity', () => {
    expect(rulesSource).toContain("val.matches('^/src/assets/images/[A-Za-z0-9_.-]+$') && !val.matches('.*\\\\.\\\\..*')");
    expect(rulesSource).toContain("val.matches('^/api/media/[A-Za-z0-9_-]+/[A-Za-z0-9_.-]+$') && !val.matches('.*\\\\.\\\\..*')");
    expect(rulesSource).toContain('isSafeUrlOrEmpty(data.evidenceImages[3])');
    expect(rulesSource).toContain('.data.published == incoming().published');
  });
});
