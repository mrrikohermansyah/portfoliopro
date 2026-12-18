export const profile = {
  name: "Riko Hermansyah",
  title: "Product designer & front-end developer",
  location: "Vancouver, BC",
  shortBio:
    "I turn complex ideas into thoughtful digital experiences, bringing product strategy, interface design, and accessible front-end craft together.",
  biography: [
    "I’m a multidisciplinary designer and developer who enjoys making useful things feel clear, considered, and human. My work spans early product discovery through detailed interface design and production-ready front-end implementation.",
    "I collaborate closely with teams to understand the problem before reaching for a solution. I value curiosity, plain language, accessibility, and the small details that make a product feel effortless.",
  ],
  email: "hello@example.com",
  socials: [
    { label: "LinkedIn", url: "https://www.linkedin.com/in/riko-hermansyah-demo/" },
    { label: "GitHub", url: "https://github.com/riko-hermansyah-demo" },
  ],
};

export const projects = [
  {
    slug: "northstar-finance",
    title: "Northstar Finance",
    category: "Product design",
    summary: "A calmer way for first-time investors to understand their money.",
    year: "2025",
    featured: true,
    visual: "visual-sage",
    overview:
      "A personal finance concept that helps new investors build confidence through clear explanations, approachable planning tools, and a steady view of progress.",
    problem:
      "People new to investing often encounter unfamiliar language and dense dashboards before they can answer basic questions about their goals.",
    objectives: [
      "Make the first investment journey feel understandable.",
      "Help people connect account activity to their own goals.",
      "Present financial information with clarity and care.",
    ],
    implementation:
      "I mapped the onboarding journey, prototyped a guided goal-setting flow, and designed a responsive dashboard with progressive disclosure and plain-language explanations.",
    challenges:
      "The main challenge was balancing a useful amount of financial detail with a reassuring interface that did not oversimplify important decisions.",
    outcomes:
      "The concept established a reusable component language and a testable onboarding prototype for future user research.",
    technologies: ["Figma", "Design systems", "Prototyping", "Accessibility"],
    gallery: [
      { alt: "Illustrative sage-toned dashboard composition", visual: "visual-sage" },
      { alt: "Warm neutral planning interface composition", visual: "visual-sand" },
    ],
    externalUrl: "",
    githubUrl: "",
  },
  {
    slug: "fieldnotes",
    title: "Fieldnotes",
    category: "Web experience",
    summary: "A lightweight publishing space for documenting work in the field.",
    year: "2024",
    featured: true,
    visual: "visual-terracotta",
    overview:
      "Fieldnotes is a responsive editorial platform concept for small research teams to capture observations and share their findings.",
    problem:
      "Field observations can end up scattered across devices and documents, making it difficult for a team to find the context behind a decision.",
    objectives: [
      "Make adding a note quick on any screen size.",
      "Keep context and source information connected.",
      "Give published findings a readable editorial layout.",
    ],
    implementation:
      "I created the content model, designed mobile-first note capture, and developed a modular set of page patterns for browsing and reading research.",
    challenges:
      "The experience needed to work for quick capture in the moment while still supporting careful, structured reading afterward.",
    outcomes:
      "The resulting prototype connects field entries to themes and presents selected research as a clean, accessible story.",
    technologies: ["Vanilla JavaScript", "CSS", "HTML", "Content design"],
    gallery: [
      { alt: "Warm editorial journal cover composition", visual: "visual-terracotta" },
    ],
    externalUrl: "",
    githubUrl: "",
  },
  {
    slug: "common-ground",
    title: "Common Ground",
    category: "Service design",
    summary: "A clearer community directory for finding nearby public resources.",
    year: "2023",
    featured: false,
    visual: "visual-blue",
    overview:
      "A service design exploration that brings local community resources into one accessible, easy-to-navigate directory.",
    problem:
      "Residents may need to consult several disconnected sources to locate services, understand eligibility, or find current opening details.",
    objectives: [
      "Make resources easier to browse by need and location.",
      "Use consistent information across directory entries.",
      "Support access for people using assistive technology.",
    ],
    implementation:
      "I synthesized stakeholder interviews into a service blueprint, then developed navigation and directory prototypes informed by common user tasks.",
    challenges:
      "Information freshness and inconsistent source material required a flexible model that communicates what is known without hiding uncertainty.",
    outcomes:
      "The concept delivered a tested directory structure and content checklist for a future community pilot.",
    technologies: ["Service blueprinting", "Information architecture", "Figma", "WCAG"],
    gallery: [],
    externalUrl: "",
    githubUrl: "",
  },
  {
    slug: "still-life",
    title: "Still / Life",
    category: "Visual identity",
    summary: "A quiet identity system for a neighborhood ceramics studio.",
    year: "2022",
    featured: false,
    visual: "visual-ink",
    overview:
      "A visual identity and small web presence for a ceramics studio centered on material, process, and shared learning.",
    problem:
      "The studio needed a flexible identity that felt personal and tactile, while remaining practical across class listings, signage, and digital use.",
    objectives: [
      "Create a distinctive but adaptable visual language.",
      "Make class information easy to find.",
      "Carry a consistent tone across print and web.",
    ],
    implementation:
      "I explored typographic directions, built a compact color and layout system, and applied it to a class schedule and studio information page.",
    challenges:
      "The identity had to balance a handmade sensibility with the legibility and consistency required for everyday studio communications.",
    outcomes:
      "The final system includes reusable templates and a straightforward structure for publishing new classes.",
    technologies: ["Visual identity", "Typography", "Art direction", "Figma"],
    gallery: [],
    externalUrl: "",
    githubUrl: "",
  },
];

export const experience = [
  {
    role: "Senior Product Designer",
    organization: "Northline Digital",
    location: "Vancouver, BC",
    start: "2023-04",
    end: "",
    current: true,
    description:
      "Lead product discovery and interaction design for customer-facing digital services, partnering with engineering and research from concept through delivery.",
    highlights: [
      "Introduced shared interaction patterns across three product teams.",
      "Facilitated discovery workshops and usability studies.",
      "Partnered with engineers to improve accessibility in shipped experiences.",
    ],
  },
  {
    role: "Product Designer",
    organization: "Studio Meridian",
    location: "Remote",
    start: "2021-01",
    end: "2023-03",
    current: false,
    description:
      "Designed responsive web products for mission-driven organizations, combining research, information architecture, prototyping, and visual design.",
    highlights: [
      "Designed and documented a reusable responsive component library.",
      "Worked with clients to turn complex requirements into clear user flows.",
    ],
  },
  {
    role: "Digital Design Associate",
    organization: "Common Thread Co.",
    location: "Vancouver, BC",
    start: "2019-06",
    end: "2020-12",
    current: false,
    description:
      "Supported digital design projects from early wireframes to production handoff, with a focus on content-rich websites.",
    highlights: [
      "Created page layouts and prototypes for editorial websites.",
      "Collaborated with developers to refine responsive behavior.",
    ],
  },
];

export const skills = [
  {
    category: "Product & UX",
    items: ["Product strategy", "User research", "Interaction design", "Prototyping"],
  },
  {
    category: "Visual design",
    items: ["Visual systems", "Typography", "Art direction", "Figma"],
  },
  {
    category: "Development",
    items: ["HTML", "CSS", "JavaScript", "Accessible UI"],
  },
  {
    category: "Ways of working",
    items: ["Facilitation", "Design systems", "Documentation", "Cross-functional collaboration"],
  },
];

export const education = [
  {
    program: "BDes, Interaction Design",
    institution: "Emily Carr University of Art + Design",
    location: "Vancouver, BC",
    start: "2015",
    end: "2019",
    description:
      "Focused on human-centered design, digital prototyping, visual communication, and research methods.",
  },
  {
    program: "Certificate, Web Development Foundations",
    institution: "BCIT",
    location: "Vancouver, BC",
    start: "2020",
    end: "2021",
    description:
      "Coursework in semantic HTML, modern CSS, JavaScript fundamentals, and web accessibility.",
  },
];

export const certifications = [
  {
    name: "Accessibility for Designers",
    issuer: "Interaction Design Foundation",
    issued: "2024-06",
    credentialId: "",
    credentialUrl: "",
  },
  {
    name: "Human-Centered Design",
    issuer: "IDEO U",
    issued: "2023-09",
    credentialId: "",
    credentialUrl: "",
  },
];
