/**
 * Portfolio data, transcribed from docs/00-source/CV_Pham_Thanh_Chung_TechLead_V3_2Pages.pdf
 * (US-ABOUT-001). Data only — formatting and sorting live in src/lib/.
 * The phone number on the CV is deliberately not published (NFR-06).
 */

export interface ExperienceProject {
  name: string;
  context: string;
  highlights: string[];
}

export interface ExperienceEntry {
  company: string;
  role: string;
  start: string;
  end: string | null;
  projects: ExperienceProject[];
}

export interface Profile {
  name: string;
  title: string;
  summary: string;
  location: string;
  email: string;
  githubUrl: string;
  linkedinUrl: string;
  skills: { group: string; items: string[] }[];
  experience: ExperienceEntry[];
  education: { school: string; degree: string; start: string; end: string };
  certifications: { name: string; year: number }[];
  languages: { name: string; level: string }[];
}

export const profile: Profile = {
  name: "Pham Thanh Chung",
  title: "Technical Lead | Senior Backend Architect",
  summary:
    "Expert Technical Leadership: Over 12 years of experience in full-cycle software development, focusing on scalable Backend architectures and high-performance systems. Core Technology Stack: Expert in Node.js (8+ years) and Java Spring Boot (4+ years). Advanced proficiency in PHP (Laravel) and React/NextJS. System Design: Proven expertise in Microservices, Event-Driven Architecture with Kafka, and real-time data processing. Cloud & DevOps: Strong competency in Docker, Kubernetes (K8s), and AWS infrastructure with automated CI/CD pipelines. Strategic Leadership: Experienced in leading Agile teams, conducting code reviews, and mentoring developers.",
  location: "Ha Noi, Vietnam",
  email: "it.chungpt1291@gmail.com",
  githubUrl: "https://github.com/prxxie",
  linkedinUrl: "https://www.linkedin.com/in/prxxie",
  skills: [
    {
      group: "Languages & Frameworks",
      items: ["Node.js (NestJS, Express)", "Java (Spring Boot)", "PHP (Laravel, Yii2)", "TypeScript", "Python"],
    },
    {
      group: "Database & Storage",
      items: ["MySQL", "PostgreSQL", "MongoDB", "Neo4j (Graph Database)", "Redis (Caching)"],
    },
    {
      group: "Architecture & Messaging",
      items: ["Microservices", "RESTful API", "GraphQL", "Apache Kafka", "RabbitMQ", "Socket.IO"],
    },
    {
      group: "Infrastructure & DevOps",
      items: ["AWS", "Docker", "Kubernetes", "CI/CD (GitLab-CI, Jenkins)", "Linux/CentOS"],
    },
  ],
  experience: [
    {
      company: "FPT Software",
      role: "Technical Lead / Senior Backend Developer",
      start: "2021-04",
      end: null,
      projects: [
        {
          name: "SK Cloudz MCMP",
          context: "Korea",
          highlights: [
            "Architected a multi-cloud management platform focused on cost optimization and efficiency.",
            "Integrated AI Agent Chatbots for automated cloud resource recommendations.",
          ],
        },
        {
          name: "OMSS",
          context: "Switzerland",
          highlights: [
            "Served as Sub Leader for an invoice management system for a global retail leader.",
            "Engineered real-time data synchronization between warehouse and e-commerce using Kafka and Debezium.",
            "Implemented Microservices on K8s and AWS, ensuring high system availability.",
          ],
        },
      ],
    },
    {
      company: "IFI Solution",
      role: "Technical Team Lead / Fullstack Developer",
      start: "2019-09",
      end: "2021-04",
      projects: [
        {
          name: "iProfile",
          context: "Italy",
          highlights: [
            "Led engineering for an HR/risk management system. Utilized Neo4j Graph Database for complex organizational mapping.",
          ],
        },
        {
          name: "ITSM",
          context: "Enel Corporation",
          highlights: [
            "Developed subsystems for IT Service Management and GDPR compliance using ServiceNow and Angular.",
          ],
        },
      ],
    },
    {
      company: "Relipa Software",
      role: "Senior Fullstack Developer",
      start: "2018-02",
      end: "2019-08",
      projects: [
        {
          name: "Kireilign",
          context: "Japan",
          highlights: [
            "Designed a dental management system with real-time communication via Socket.IO and high-performance EMR indexing.",
          ],
        },
      ],
    },
    {
      company: "VNPT Technology",
      role: "Backend Developer",
      start: "2013-06",
      end: "2018-02",
      projects: [
        {
          name: "TVOD2",
          context: "",
          highlights: [
            "Optimized video transcoding and content delivery for a high-traffic VOD platform.",
          ],
        },
      ],
    },
  ],
  education: {
    school: "Hanoi University of Business and Technology",
    degree: "Bachelor of Information Technology (GPA: 7.2/10)",
    start: "2009",
    end: "2013",
  },
  certifications: [
    { name: "CCARF", year: 2026 },
    { name: "CCARP", year: 2026 },
  ],
  languages: [
    { name: "English", level: "Professional Working Proficiency" },
    { name: "Vietnamese", level: "Native" },
  ],
};
