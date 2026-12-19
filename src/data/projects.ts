export type Project = {
  id: string;
  title: string;
  category: string;
  year: string;
  period: string;
  stack: string;
  sections: readonly { heading?: string; body: string }[];
  links: readonly { label: string; href: string }[];
  featured?: {
    art: "stylist" | "research" | "booking" | "market" | "library";
    workCover?: string;
    tabLabel: string;
    description: string;
  };
};

export const PROJECTS: readonly Project[] = [
  {
    id: "aodai-nhauyen-ai",
    title: "Áo Dài Nhã Uyên",
    category: "AI stylist for Vietnamese fashion",
    year: "2026",
    period: "Apr 2026 – Jun 2026",
    stack: "React · TypeScript · Vite · ASP.NET Core · EF Core · PostgreSQL · Vertex AI",
    sections: [
      {
        heading: "The problem",
        body:
          "A shopper could ask for a size or style and get a confident recommendation for something the boutique didn’t stock.",
      },
      {
        heading: "How I checked the answers",
        body:
          "I compared the Vertex AI stylist’s replies with the catalog and revised its prompts when the two disagreed. I also built tools for business analysis as part of our five-person team.",
      },
    ],
    links: [
      {
        label: "Visit boutique",
        href: "https://aodainhauyen.io.vn",
      },
    ],
    featured: {
      art: "stylist",
      workCover: "/covers/stylist-koi.webp",
      tabLabel: "AI stylist",
      description:
        "My AI stylist helps shoppers choose an áo dài from the boutique’s catalog. Our team reached the Top 25 in the VHE Startup Challenge.",
    },
  },
  {
    id: "worldquant-alpha-ops",
    title: "WorldQuant BRAIN",
    category: "Quant research automation",
    year: "2026",
    period: "Jun 2026 – Present",
    stack: "Python · PostgreSQL · Go (Gin) · React",
    sections: [
      {
        heading: "The problem",
        body:
          "Manually reviewing similar trading signals takes time, and running duplicates uses up simulation quota.",
      },
      {
        heading: "How it works",
        body:
          "I used a typed grammar to generate expressions in Python and stored candidates in PostgreSQL. A novelty check runs before the simulation workers pick up a candidate. The Go API controls who can monitor or manage the queue.",
      },
    ],
    links: [],
    featured: {
      art: "research",
      tabLabel: "Quant research",
      description:
        "My research pipeline filters out duplicate trading signals before simulation. Researchers can see what’s running and how much quota remains.",
    },
  },
  {
    id: "appointment-booking-miniapp",
    title: "Zalo Appointments",
    category: "Public service booking in Chợ Lớn",
    year: "2026",
    period: "Jun 2026 – Oct 2026",
    stack: "ReactJS · .NET · PostgreSQL · Zalo Mini App · REST/JSON",
    sections: [
      {
        heading: "Booking and follow-up",
        body:
          "I connected the Zalo Mini App to a .NET API, transactional email and S3-compatible document storage. Each appointment has a permanent log of requests.",
      },
      {
        heading: "After launch",
        body:
          "I added a feedback form backed by PostgreSQL, reviewed residents’ ratings and used their comments to prioritize fixes.",
      },
    ],
    links: [
      {
        label: "Open in Zalo",
        href: "https://zalo.me/s/1647974494080468225/?utm_source=zalo-qr",
      },
    ],
    featured: {
      art: "booking",
      tabLabel: "Public services",
      description:
        "Residents of Chợ Lớn can book a public service appointment and rate their visit inside Zalo. Staff can trace each request.",
    },
  },
  {
    id: "onlinemarket-ai",
    title: "OnlineMarket",
    category: "Shopping assistant",
    year: "2026",
    period: "Jul 2026 – Oct 2026",
    stack: "ASP.NET Core 10 · EF Core · MySQL 8.0 · React 19 · TypeScript",
    sections: [
      {
        heading: "One API for shoppers and staff",
        body:
          "I connected the React storefront and admin site to one ASP.NET Core API for orders, inventory and promotions. Chat responses stream as the assistant calls its tools.",
      },
      {
        heading: "How I tested it",
        body:
          "I ran Playwright tests against the customer and admin workflows on staging. The app also records an audit trail that masks sensitive values.",
      },
    ],
    links: [
      {
        label: "View staging site",
        href: "https://staging-online-market.jadt.io.vn/",
      },
      {
        label: "GitHub",
        href: "https://github.com/tongthanhdat009/OnlineMarket",
      },
      {
        label: "Admin demo",
        href: "https://staging-admin-online-market.jadt.io.vn/orders",
      },
    ],
    featured: {
      art: "market",
      tabLabel: "E-commerce",
      description:
        "The shopping assistant can use seven tools, including one that adds a product to a shopper’s cart directly from chat.",
    },
  },
  {
    id: "phobert-sentiment",
    title: "PhoBERT",
    category: "Vietnamese sentiment analysis",
    year: "2026",
    period: "Jan 2026 – Apr 2026",
    stack: "Python · PyTorch · PhoBERT · NLP · TF-IDF",
    sections: [
      {
        heading: "The problem",
        body:
          "Vietnamese students often use informal phrases or negation that a word-by-word sentiment score misses.",
      },
      {
        heading: "How we evaluated it",
        body:
          "I labeled segments of student feedback and fine-tuned PhoBERT in PyTorch. We benchmarked the model against TF-IDF and SentiWordNet. I also built a Flask API that returns the predicted sentiment.",
      },
    ],
    links: [
      {
        label: "GitHub",
        href:
          "https://github.com/tongthanhdat009/Student-Feedback-Sentiment-Analysis",
      },
      {
        label: "Conference",
        href: "https://aiia.ntt.edu.vn/",
      },
      {
        label: "Research files",
        href:
          "https://drive.google.com/drive/folders/1C_Yt4tux01mSHYoEwAikdKFQt_yADqRz",
      },
    ],
    featured: {
      art: "library",
      tabLabel: "Vietnamese NLP",
      description:
        "I fine-tuned PhoBERT to identify sentiment in Vietnamese student feedback. We presented the results at the AIIA Conference.",
    },
  },
  {
    id: "airline-ticket-booking",
    title: "Jadt Airline",
    category: "Flight reservations",
    year: "2026",
    period: "Jan 2026 – Feb 2026",
    stack: "Java · Spring Boot · REST API · JWT · MySQL",
    sections: [
      {
        body:
          "I built a flight booking site and its admin dashboard, designed the MySQL schema and Spring Boot API, and deployed both apps with Docker and Nginx.",
      },
    ],
    links: [
      {
        label: "Visit site",
        href: "https://jadt-airline.io.vn",
      },
      {
        label: "GitHub",
        href:
          "https://github.com/tongthanhdat009/Airline-Ticket-Booking-Website",
      },
    ],
  },
  {
    id: "flashcard-learning-hub",
    title: "Flashcard Learning Hub",
    category: "Spaced repetition",
    year: "2026",
    period: "Feb 2026 – Mar 2026",
    stack: "Laravel · PHP · Blade · MySQL · Nginx",
    sections: [
      {
        body:
          "I built a Laravel app where students create their own decks and review cards at spaced intervals. I handled the study flow, database and deployment.",
      },
    ],
    links: [
      {
        label: "GitHub",
        href: "https://github.com/tongthanhdat009/Flashcard-Learning-Hub",
      },
    ],
  },
  {
    id: "school-bus-scheduling",
    title: "School Bus Tracker",
    category: "Scheduling and route tracking",
    year: "2025",
    period: "Sep 2025 – Dec 2025",
    stack: "ReactJS · Node.js · ExpressJS · MySQL · Figma",
    sections: [
      {
        body:
          "I worked on a four-person team to help schools assign buses to shifts and follow routes in real time. I built the backend for stops, shifts and assignments.",
      },
    ],
    links: [
      {
        label: "Backend",
        href: "https://github.com/tongthanhdat009/cnpm-backend",
      },
      {
        label: "Frontend",
        href: "https://github.com/tongthanhdat009/cnpm-frontend",
      },
      {
        label: "Figma",
        href:
          "https://www.figma.com/design/JZ83l1l8xcJxHwtDr1CDJR/C%C3%B4ng-ngh%E1%BB%87-ph%E1%BA%A7n-m%E1%BB%81m?node-id=0-1&t=nHVeAn396cQpg9xN-1",
      },
    ],
  },
  {
    id: "facebook-clone-chatbot",
    title: "Social Messaging",
    category: "Chatbot testing",
    year: "2025",
    period: "Mar 2025 – May 2025",
    stack: "ReactJS · Spring Boot · MySQL · AI Chatbot · Git",
    sections: [
      {
        body:
          "I built direct messaging with an integrated chatbot and drafted repeatable test conversations to check how well it answered.",
      },
    ],
    links: [
      {
        label: "GitHub",
        href: "https://github.com/tongthanhdat009/facebook-clone",
      },
    ],
  },
  {
    id: "ecommerce-qa-automation",
    title: "E-commerce QA",
    category: "API and browser testing",
    year: "2024",
    period: "Sep 2024 – Dec 2024",
    stack: "Postman · Selenium · Java · PHP · MySQL",
    sections: [
      {
        body:
          "I wrote Selenium tests for the storefront and Postman tests for the API. The report includes exact steps for reproducing each issue.",
      },
    ],
    links: [
      {
        label: "QA report",
        href:
          "https://1drv.ms/b/c/ba7edbd1970465a4/IQDU5ZIigW4oRasgrLeNBFKtAX81J-vFrcwbI8LeJ9ITk7I?e=9Quelz",
      },
    ],
  },
  {
    id: "android-instagram-clone",
    title: "Android Social Feed",
    category: "Real-time mobile updates",
    year: "2024",
    period: "Sep 2024 – Dec 2024",
    stack: "Java · Android Studio · Firebase · Git",
    sections: [
      {
        body:
          "I built the Android screens in Java and connected the feed to Firebase so that posts update in real time.",
      },
    ],
    links: [
      {
        label: "GitHub",
        href: "https://github.com/tongthanhdat009/Instargram-Clone",
      },
    ],
  },
  {
    id: "sporting-goods-ux-ui",
    title: "Sporting Goods Store",
    category: "Shopping and checkout design",
    year: "2025",
    period: "Jan 2025 – May 2025",
    stack: "Figma · Wireframing · Prototyping · UX Design",
    sections: [
      {
        body:
          "I designed a clickable Figma prototype covering product discovery and checkout, then documented the research behind the design.",
      },
    ],
    links: [
      {
        label: "Figma prototype",
        href:
          "https://www.figma.com/design/kXz6N2Fvg3xfINzQ11AGOl/Thi%E1%BA%BFt-k%E1%BA%BF-giao-di%E1%BB%87n?node-id=1476-55697&t=mli0RO9ohD9bH6h6-1",
      },
      {
        label: "Design report",
        href:
          "https://drive.google.com/file/d/1_bdj5499HQ_nyP2DQeYV6z6jTmVT2fwJ/view?usp=sharing",
      },
    ],
  },
];

export const FEATURED = PROJECTS.flatMap((project) =>
  project.featured ? [{ ...project, featured: project.featured }] : [],
);
