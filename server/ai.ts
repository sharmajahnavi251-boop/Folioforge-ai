import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type {
  ExtractedRequirementSkill,
  ParsedResumeImport,
  PortfolioChatCitation,
  PortfolioData,
  SkillProficiency,
} from '../src/types/portfolio.ts';
import { clampStr, computePortfolioEvidenceOverview, sanitizeExternalUrl } from '../src/types/portfolio.ts';

export type AiEnhanceTask = 'bio' | 'tagline' | 'project_summary' | 'skills';

export interface AiEnhanceInput {
  task: AiEnhanceTask;
  role?: string;
  notes: string;
  projectTitle?: string;
}

export interface AiEnhanceResult {
  task: AiEnhanceTask;
  text?: string;
  skills?: Array<{ name: string; category: string; proficiency: 'Core' | 'Advanced' | 'Working' }>;
}

export interface OpportunityExtractionInput {
  opportunityTitle?: string;
  requirementText: string;
  portfolioSkills: Array<{ id: string; name: string; category: string }>;
  projectSummaries: Array<{ title: string; summary: string; technologies: string[] }>;
}

export interface OpportunityExtractionResult {
  opportunityTitle: string;
  extractedSkills: ExtractedRequirementSkill[];
  recommendations: string[];
  tailoredHeadline: string;
  tailoredTagline: string;
  tailoredBio: string;
}

export interface RepresentativeChatTurn {
  role: 'user' | 'assistant';
  text: string;
}

export interface RepresentativeChatResponse {
  reply: string;
  citations: PortfolioChatCitation[];
}

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY_MISSING');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export async function enhancePortfolioContent(input: AiEnhanceInput): Promise<AiEnhanceResult> {
  const ai = getClient();
  const roleContext = (input.role || 'Freelancer / Student Developer').slice(0, 120);
  const notes = input.notes.trim().slice(0, 1800);

  if (!notes) {
    throw new Error('NOTES_REQUIRED');
  }

  if (input.task === 'skills') {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Based on this person's target role ("${roleContext}") and background notes, suggest 5 to 8 concise, realistic portfolio skills grouped by category.\n\nNotes:\n${notes}`,
      config: {
        systemInstruction:
          'You are a candid career portfolio editor for students and early-career freelancers. Only suggest practical, truthful skills grounded in the notes provided. Keep skill names concise (2-4 words) and categories simple (e.g., Engineering, Design, Tools, Data).',
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              name: { type: Type.STRING },
              category: { type: Type.STRING },
              proficiency: { type: Type.STRING },
            },
            required: ['name', 'category', 'proficiency'],
          },
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '[]').trim()) as Array<{
      name?: string;
      category?: string;
      proficiency?: string;
    }>;

    const skills = parsed
      .filter((item) => item && typeof item.name === 'string' && item.name.trim().length > 0)
      .slice(0, 8)
      .map((item) => ({
        name: item.name!.trim().slice(0, 60),
        category: (item.category || 'Engineering').trim().slice(0, 40),
        proficiency: (
          item.proficiency === 'Core' || item.proficiency === 'Advanced' || item.proficiency === 'Working'
            ? item.proficiency
            : 'Core'
        ) as 'Core' | 'Advanced' | 'Working',
      }));

    return { task: 'skills', skills };
  }

  let prompt = '';
  let systemInstruction = '';

  if (input.task === 'tagline') {
    systemInstruction =
      'You are an editorial portfolio copywriter. Write one crisp, confident, human-sounding hero tagline (18 to 28 words max). Do not use buzzwords like "passionate rockstar", "synergy", or "ninja". Return plain text only without quotes.';
    prompt = `Target role: ${roleContext}\nRough notes: ${notes}\n\nWrite a single-sentence portfolio hero tagline explaining who they help and what they build.`;
  } else if (input.task === 'project_summary') {
    const title = (input.projectTitle || 'Project').slice(0, 100);
    systemInstruction =
      'You are a technical portfolio editor. Turn rough project notes into a clear 2-3 sentence case-study summary describing the problem, what was built, and the concrete result. Never invent fake metrics not present in the notes. Return plain text only.';
    prompt = `Project title: ${title}\nRole: ${roleContext}\nNotes: ${notes}\n\nWrite a crisp portfolio project summary.`;
  } else {
    systemInstruction =
      'You are an editorial portfolio copywriter for students, developers, and designers. Rewrite rough notes into a clear, warm, credible first-person About bio (65 to 110 words). Never invent fake companies or fake awards. Return plain text only.';
    prompt = `Role/Headline: ${roleContext}\nRough notes: ${notes}\n\nWrite a polished portfolio bio.`;
  }

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      systemInstruction,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
    },
  });

  return {
    task: input.task,
    text: (response.text ?? '').trim(),
  };
}

export async function extractOpportunityMatchWithAi(
  input: OpportunityExtractionInput,
): Promise<OpportunityExtractionResult> {
  const ai = getClient();
  const requirementText = input.requirementText.trim().slice(0, 5000);
  if (requirementText.length < 15) {
    throw new Error('REQUIREMENT_TOO_SHORT');
  }

  const skillsCatalog = input.portfolioSkills
    .slice(0, 40)
    .map((s) => `- id="${s.id}" | name="${s.name}" | category="${s.category}"`)
    .join('\n');

  const projectsCatalog = input.projectSummaries
    .slice(0, 15)
    .map((p) => `- ${p.title}: ${p.summary.slice(0, 180)} [${p.technologies.join(', ')}]`)
    .join('\n');

  const prompt = `Client Job / Project Requirement:\nTitle hint: ${(input.opportunityTitle || '').slice(0, 120) || 'Not specified'}\n\nRequirement text:\n${requirementText}\n\nFreelancer's Existing Portfolio Skills:\n${skillsCatalog || '(none saved)'}\n\nFreelancer's Existing Projects:\n${projectsCatalog || '(none saved)'}`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      systemInstruction:
        'You analyze client requirements for a freelancer portfolio workbench. Extract 4 to 14 distinct technical or design skills required by the client brief, map each to an existing portfolio skill id ONLY when it genuinely matches (otherwise leave matchedPortfolioSkillId empty), give 2 to 4 truthful improvement recommendations grounded strictly in the freelancer portfolio above, and draft a tailored headline, tagline (max 220 chars), and bio (70-120 words) highlighting ONLY real skills and projects already present in the portfolio. Never fabricate experience or unstated metrics.',
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          opportunityTitle: { type: Type.STRING },
          requiredSkills: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING },
                category: { type: Type.STRING },
                importance: { type: Type.STRING },
                matchedPortfolioSkillId: { type: Type.STRING },
              },
              required: ['name', 'category', 'importance'],
            },
          },
          recommendations: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          tailoredHeadline: { type: Type.STRING },
          tailoredTagline: { type: Type.STRING },
          tailoredBio: { type: Type.STRING },
        },
        required: [
          'opportunityTitle',
          'requiredSkills',
          'recommendations',
          'tailoredHeadline',
          'tailoredTagline',
          'tailoredBio',
        ],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as {
    opportunityTitle?: string;
    requiredSkills?: Array<{
      name?: string;
      category?: string;
      importance?: string;
      matchedPortfolioSkillId?: string;
    }>;
    recommendations?: string[];
    tailoredHeadline?: string;
    tailoredTagline?: string;
    tailoredBio?: string;
  };

  const validSkillIds = new Set(input.portfolioSkills.map((s) => s.id));
  const extractedSkills: ExtractedRequirementSkill[] = (parsed.requiredSkills || [])
    .filter((item) => item && typeof item.name === 'string' && item.name.trim().length > 0)
    .slice(0, 16)
    .map((item) => ({
      name: item.name!.trim().slice(0, 60),
      category: (item.category || 'Engineering').trim().slice(0, 40),
      importance: item.importance === 'nice_to_have' ? 'nice_to_have' : 'must_have',
      matchedPortfolioSkillId:
        item.matchedPortfolioSkillId && validSkillIds.has(item.matchedPortfolioSkillId)
          ? item.matchedPortfolioSkillId
          : undefined,
    }));

  return {
    opportunityTitle:
      (parsed.opportunityTitle || input.opportunityTitle || 'Client Opportunity')
        .trim()
        .slice(0, 120),
    extractedSkills,
    recommendations: (parsed.recommendations || [])
      .map((r) => String(r).trim().slice(0, 220))
      .filter(Boolean)
      .slice(0, 5),
    tailoredHeadline: (parsed.tailoredHeadline || '').trim().slice(0, 120),
    tailoredTagline: (parsed.tailoredTagline || '').trim().slice(0, 240),
    tailoredBio: (parsed.tailoredBio || '').trim().slice(0, 1400),
  };
}

export async function chatWithPortfolioRepresentative(input: {
  portfolio: PortfolioData;
  question: string;
  history?: RepresentativeChatTurn[];
  opportunityTitle?: string;
}): Promise<RepresentativeChatResponse> {
  const ai = getClient();
  const question = input.question.trim().slice(0, 500);
  if (question.length < 2) {
    throw new Error('QUESTION_TOO_SHORT');
  }

  const p = input.portfolio;
  const overview = computePortfolioEvidenceOverview(p);

  const skillLines = overview.records
    .slice(0, 30)
    .map((rec) => {
      const tierText =
        rec.tier === 'repo_checked'
          ? 'Repository-checked via GitHub REST API'
          : rec.tier === 'evidence_attached'
            ? `Backed by ${rec.projectsWithProof.length} project(s)`
            : 'Declared skill (no linked project proof)';
      const projectTitles = rec.connectedProjects.map((pr) => pr.title).join(', ');
      return `- ${rec.skill.name} (${rec.skill.category}, ${rec.skill.proficiency}${rec.skill.years ? `, ${rec.skill.years}` : ''}) -> ${tierText}${projectTitles ? `; projects: ${projectTitles}` : ''}`;
    })
    .join('\n');

  const projectLines = p.projects
    .slice(0, 20)
    .map((pr) => {
      const gh = (p.githubEvidence || []).find(
        (ev) => ev.projectId === pr.id || (pr.repoUrl && ev.repoUrl === pr.repoUrl),
      );
      const ghNote = gh
        ? ` | Verified GitHub snapshot (${gh.repoFullName}): ${gh.stars} stars, ${gh.totalCommits} commits, ${gh.contributorCount} contributors, languages: ${gh.languages
            .slice(0, 4)
            .map((l) => `${l.name} ${l.percentage}%`)
            .join(', ')}`
        : '';
      return `- [id="${pr.id}"] ${pr.title} (${pr.year || 'N/A'}, ${pr.category || 'Project'}, Role: ${pr.role || 'Builder'}): ${pr.summary}${pr.outcome ? ` Outcome: ${pr.outcome}` : ''} Tech: ${pr.technologies.join(', ')}.${pr.liveUrl ? ` Live URL: ${pr.liveUrl}` : ''}${pr.repoUrl ? ` Repo URL: ${pr.repoUrl}` : ''}${ghNote}`;
    })
    .join('\n');

  const testimonialLines = p.testimonials
    .slice(0, 8)
    .map((t) => `- "${t.quote}" — ${t.author}${t.role ? `, ${t.role}` : ''}${t.organization ? ` (${t.organization})` : ''}`)
    .join('\n');

  const publishedContext = `PUBLISHED PORTFOLIO DATA FOR ${p.profile.fullName}:
Public URL: /p/${p.slug}${input.opportunityTitle ? `\nTailored Opportunity Focus: ${input.opportunityTitle}` : ''}
Headline: ${p.profile.headline}
Tagline: ${p.profile.tagline}
Location: ${p.profile.location || 'Not listed'}
Availability: ${p.profile.availability || 'Not listed'}
Experience: ${p.profile.experienceYears || 'Not listed'}
Education / Focus: ${p.profile.educationOrFocus || 'Not listed'}
Bio: ${p.profile.bio}

Skills & Evidence Status (${overview.coveredCount}/${overview.totalSkills} skills backed by project proof):
${skillLines || '- None listed'}

Published Projects:
${projectLines || '- None listed'}

Recommendations:
${testimonialLines || '- None listed'}

Public Contact Info:
Email: ${p.contact.email || 'Not listed'}
Website: ${p.contact.website || 'Not listed'}
GitHub: ${p.contact.github || 'Not listed'}
LinkedIn: ${p.contact.linkedin || 'Not listed'}
Dribbble: ${p.contact.dribbble || 'Not listed'}
Booking URL: ${p.contact.bookingUrl || 'Not listed'}`;

  const historyLines = (input.history || [])
    .slice(-6)
    .map((turn) => `${turn.role === 'user' ? 'Visitor' : 'Representative'}: ${turn.text.slice(0, 500)}`)
    .join('\n');

  const prompt = `${historyLines ? `Recent Conversation:\n${historyLines}\n\n` : ''}Visitor Question:\n${question}`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      systemInstruction: `You are the AI Portfolio Representative speaking on behalf of ${p.profile.fullName} to prospective clients and recruiters visiting their public portfolio.

STRICT GROUNDING RULES:
1. Answer ONLY using facts explicitly stated in the PUBLISHED PORTFOLIO DATA block below.
2. NEVER invent skills, years of experience, client names, hourly rates, private analytics, unpublished drafts, or unstated project metrics.
3. If a visitor asks about something not present in the published portfolio (such as pricing, salary expectations, or unlisted skills), candidly state that it is not listed on the published portfolio and invite them to reach out using the listed public contact email or inquiry form.
4. Keep "reply" clear, professional, and concise (2 to 5 sentences, or brief bullet points when listing projects/skills). Distinguish between repository-checked / project-backed skills and declared-only skills when relevant.
5. In "citations", return ONLY existing project IDs (e.g., "prj-1") from Published Projects that directly support your answer, along with a concise reason. Return an empty citations array if no specific project is referenced.

${publishedContext}`,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          reply: { type: Type.STRING },
          citations: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                projectId: { type: Type.STRING },
                reason: { type: Type.STRING },
              },
              required: ['projectId', 'reason'],
            },
          },
        },
        required: ['reply', 'citations'],
      },
    },
  });

  const rawText = (response.text ?? '').trim();
  const projectMap = new Map(p.projects.map((proj) => [proj.id, proj]));

  try {
    const parsed = JSON.parse(rawText) as {
      reply?: string;
      citations?: Array<{ projectId?: string; reason?: string }>;
    };
    const reply = (parsed.reply || '').trim() || rawText;
    const seenIds = new Set<string>();
    const citations: PortfolioChatCitation[] = (parsed.citations || [])
      .filter((c): c is { projectId: string; reason?: string } => Boolean(c && typeof c.projectId === 'string'))
      .map((c) => {
        const proj = projectMap.get(c.projectId.trim());
        if (!proj || seenIds.has(proj.id)) return null;
        seenIds.add(proj.id);
        return {
          projectId: proj.id,
          projectTitle: proj.title,
          reason: clampStr(c.reason, 120) || 'Referenced published project',
        };
      })
      .filter((item): item is PortfolioChatCitation => item !== null)
      .slice(0, 4);

    return { reply, citations };
  } catch {
    return { reply: rawText, citations: [] };
  }
}

export async function importResumeContentWithAi(rawResumeText: string): Promise<ParsedResumeImport> {
  const ai = getClient();
  const cleanText = rawResumeText.trim().slice(0, 24000);
  if (cleanText.length < 40) {
    throw new Error('RESUME_TOO_SHORT');
  }

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Extract structured portfolio draft fields strictly from this resume / CV text:\n\n${cleanText}`,
    config: {
      systemInstruction:
        'You parse resume/CV text into clean portfolio fields for FolioForge AI. Extract ONLY facts explicitly stated in the resume text. NEVER invent fake metrics, years, URLs, or skills not mentioned. Return empty strings for missing fields. Limit skills to 25 and projects to 8.',
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          fullName: { type: Type.STRING },
          headline: { type: Type.STRING },
          tagline: { type: Type.STRING },
          bio: { type: Type.STRING },
          location: { type: Type.STRING },
          experienceYears: { type: Type.STRING },
          educationOrFocus: { type: Type.STRING },
          contactEmail: { type: Type.STRING },
          contactGithub: { type: Type.STRING },
          contactLinkedin: { type: Type.STRING },
          contactWebsite: { type: Type.STRING },
          skills: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING },
                category: { type: Type.STRING },
                proficiency: { type: Type.STRING },
                years: { type: Type.STRING },
              },
              required: ['name', 'category', 'proficiency'],
            },
          },
          projects: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                role: { type: Type.STRING },
                year: { type: Type.STRING },
                category: { type: Type.STRING },
                summary: { type: Type.STRING },
                outcome: { type: Type.STRING },
                technologies: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                repoUrl: { type: Type.STRING },
                liveUrl: { type: Type.STRING },
              },
              required: ['title', 'summary', 'technologies'],
            },
          },
        },
        required: ['fullName', 'skills', 'projects'],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as Record<string, unknown>;
  const rawSkills = Array.isArray(parsed.skills) ? parsed.skills : [];
  const rawProjects = Array.isArray(parsed.projects) ? parsed.projects : [];

  const skills = rawSkills
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .slice(0, 25)
    .map((item) => {
      const prof = item.proficiency;
      const proficiency: SkillProficiency =
        prof === 'Core' || prof === 'Advanced' || prof === 'Working' ? prof : 'Core';
      return {
        name: clampStr(typeof item.name === 'string' ? item.name : '', 60),
        category: clampStr(typeof item.category === 'string' ? item.category : 'Engineering', 50) || 'Engineering',
        proficiency,
        years: clampStr(typeof item.years === 'string' ? item.years : '', 24),
      };
    })
    .filter((s) => s.name.length > 0);

  const projects = rawProjects
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .slice(0, 8)
    .map((item) => ({
      title: clampStr(typeof item.title === 'string' ? item.title : '', 100),
      role: clampStr(typeof item.role === 'string' ? item.role : '', 80),
      year: clampStr(typeof item.year === 'string' ? item.year : '', 20),
      category: clampStr(typeof item.category === 'string' ? item.category : 'Project', 50),
      summary: clampStr(typeof item.summary === 'string' ? item.summary : '', 1200),
      outcome: clampStr(typeof item.outcome === 'string' ? item.outcome : '', 300),
      technologies: Array.isArray(item.technologies)
        ? item.technologies.map((t) => clampStr(String(t), 40)).filter(Boolean).slice(0, 12)
        : [],
      repoUrl: sanitizeExternalUrl(typeof item.repoUrl === 'string' ? item.repoUrl : ''),
      liveUrl: sanitizeExternalUrl(typeof item.liveUrl === 'string' ? item.liveUrl : ''),
    }))
    .filter((p) => p.title.length > 0);

  return {
    fullName: clampStr(typeof parsed.fullName === 'string' ? parsed.fullName : '', 80),
    headline: clampStr(typeof parsed.headline === 'string' ? parsed.headline : '', 120),
    tagline: clampStr(typeof parsed.tagline === 'string' ? parsed.tagline : '', 240),
    bio: clampStr(typeof parsed.bio === 'string' ? parsed.bio : '', 1500),
    location: clampStr(typeof parsed.location === 'string' ? parsed.location : '', 80),
    experienceYears: clampStr(typeof parsed.experienceYears === 'string' ? parsed.experienceYears : '', 40),
    educationOrFocus: clampStr(typeof parsed.educationOrFocus === 'string' ? parsed.educationOrFocus : '', 140),
    skills,
    projects,
    contactEmail: clampStr(typeof parsed.contactEmail === 'string' ? parsed.contactEmail : '', 120),
    contactGithub: sanitizeExternalUrl(typeof parsed.contactGithub === 'string' ? parsed.contactGithub : ''),
    contactLinkedin: sanitizeExternalUrl(typeof parsed.contactLinkedin === 'string' ? parsed.contactLinkedin : ''),
    contactWebsite: sanitizeExternalUrl(typeof parsed.contactWebsite === 'string' ? parsed.contactWebsite : ''),
    isMock: false,
  };
}

