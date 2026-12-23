/**
 * Fallback content used when Supabase is not configured, and the source of
 * supabase/seed.sql. Everything here is either taken from the organisers' brief
 * or explicitly marked as provisional / example content. Nothing in this file
 * should present an unconfirmed detail as fact.
 */
import type {
  Announcement,
  CommitteeMember,
  Edition,
  Faq,
  GalleryAsset,
  MapPlace,
  Opportunity,
  Partner,
  Resource,
  Room,
  Session,
  ShowcaseItem,
  StudentPresenter,
  Presentation,
  Speaker,
  Sponsor,
  TimelineEvent,
  Workshop,
} from "@/lib/types";

export const seedEdition: Edition = {
  id: "edition-2026",
  year: 2026,
  slug: "2026",
  name: "INSPIRE 2026",
  theme: "Digital Health: From Innovation to Evidence",
  themeStatement:
    "Exploring how emerging technologies are transforming healthcare, and the evidence needed to translate innovation into meaningful clinical impact.",
  date: "2026-11-21",
  startTime: "08:00",
  endTime: "15:50",
  timezone: "Europe/London",
  venueName: "Lincoln Medical School",
  venueInstitution: "University of Lincoln",
  venueAddress: "University of Lincoln, Brayford Pool, Lincoln LN6 7TS",
  venueNotes: null,
  expectedAttendance: 250,
  status: null,
  registrationUrl: null,
  registrationNote:
    "Registration details are published by the conference team. If you have already registered, bring your confirmation with you on the day.",
  eventDayMode: false,
  postEventMode: false,
  isCurrent: true,
  highlights: null,
  hostInstitution: "Lincoln Medical School, University of Lincoln",
  posterDeadline: "2026-11-13",
  posterRequirements: [
    "Accepted poster presenters should submit their poster by Friday 13 November 2026.",
    "Posters may be landscape or portrait.",
    "Bring a printed copy of your poster to the conference.",
  ],
  abstractConfig: {
    submissionsOpen: false,
    opensAt: null,
    closesAt: null,
    sectionWordLimit: 150,
    totalWordLimit: 300,
    categories: [
      "Digital health and technology",
      "Clinical research",
      "Medical education",
      "Public health and inequalities",
      "Surgery and simulation",
      "Laboratory and translational science",
      "Quality improvement and audit",
    ],
    presentationTypes: ["Poster presentation", "Oral presentation"],
    allowFiles: true,
    maxFileMb: 10,
    eligibility: [
      "The presenting author is a medical student or early-career researcher.",
      "The work has not been misrepresented and all co-authors have agreed to submission.",
    ],
    formatting: [
      "Structure your abstract as Background, Aim, Methods, Results and Conclusion.",
      "Do not include identifiable patient information.",
      "Use standard abbreviations, written out in full at first use.",
    ],
  },
};

const lmsRoom = (code: string): Room => ({
  id: `room-${code.toLowerCase()}`,
  name: code,
  building: "Ross Lucas Medical Sciences Building (Lincoln Medical School)",
  floor: code.charAt(3) === "0" ? "Ground floor" : "Second floor",
  directions: null,
  capacity: null,
});

/**
 * The rooms the University has booked for INSPIRE. Any spare LMS room can be
 * set aside as a prayer room on the day.
 */
export const seedRooms: Room[] = [
  {
    id: "room-main",
    name: "INB0114 Lecture Theatre",
    building: "Isaac Newton Building (INB)",
    floor: null,
    directions: "Follow the INSPIRE signs from the registration desk.",
    capacity: null,
  },
  {
    id: "room-inb0113",
    name: "INB0113 Atrium",
    building: "Isaac Newton Building (INB)",
    floor: null,
    directions: null,
    capacity: null,
  },
  { ...lmsRoom("LMS0005"), id: "room-lms005" },
  ...["LMS0008", "LMS0011", "LMS2002", "LMS2003", "LMS2004", "LMS2005", "LMS2006", "LMS2007", "LMS2008", "LMS2009", "LMS2011"].map(lmsRoom),
  {
    id: "room-inb",
    name: "Isaac Newton Building (room to be confirmed)",
    building: "Isaac Newton Building (INB)",
    floor: null,
    directions: null,
    capacity: null,
  },
];

/** Times are UK local (GMT in November, so UTC+0). */
const at = (hhmm: string) => `2026-11-21T${hhmm}:00Z`;
const session = (
  sort: number,
  slug: string,
  title: string,
  category: Session["category"],
  start: string,
  end: string,
  description: string,
  extra: Partial<Session> = {},
): Session => ({
  id: `s-${slug}`,
  slug,
  title,
  category,
  startsAt: at(start),
  endsAt: at(end),
  roomId: null,
  description,
  objectives: [],
  capacity: null,
  workshopId: null,
  speakerIds: [],
  isProvisional: false,
  sort,
  ...extra,
});

/**
 * The confirmed timetable for 21 November 2026. Speakers, rooms and which
 * workshops run in each workshop session are added in the admin dashboard
 * once confirmed.
 */
export const seedSessions: Session[] = [
  session(10, "breakfast", "Breakfast", "break", "08:00", "09:00", "Arrive, collect your badge at the registration desk in the Isaac Newton Building and have breakfast: tea, coffee, water and breakfast pastries, served in front of the café."),
  session(20, "welcome-and-housekeeping", "Welcome and housekeeping", "keynote", "09:00", "09:15", "An introduction to INSPIRE 2026, this year's theme and the shape of the day.", { roomId: "room-main" }),
  session(30, "keynote-1", "Keynote speaker 1", "keynote", "09:15", "09:45", "The first keynote of the day. The speaker will be announced soon.", { roomId: "room-main" }),
  session(40, "refreshment-break", "Refreshment break", "break", "09:45", "10:00", "Tea, coffee and water, served in the Isaac Newton Building in front of the café."),
  session(50, "keynote-2", "Keynote speaker 2", "keynote", "10:00", "10:30", "The second keynote of the day. The speaker will be announced soon.", { roomId: "room-main" }),
  session(60, "oral-presentations-inb", "Oral presentations: Isaac Newton Building", "research", "10:30", "11:30", "Five selected delegates present their research, with time for questions. Runs at the same time as the LMS0005 stream.", { roomId: "room-inb" }),
  session(65, "oral-presentations-lms005", "Oral presentations: LMS0005", "research", "10:30", "11:30", "Four selected delegates present their research, with time for questions. Runs at the same time as the Isaac Newton Building stream, with one fewer talk to allow for the walk between buildings.", { roomId: "room-lms005" }),
  session(70, "lunch-and-posters", "Lunch and poster presentations", "research", "11:30", "12:45", "Lunch alongside the poster exhibition: a sandwich or wrap, crisps and fruit, with tea, coffee and juices, served in the Isaac Newton Building in front of the café. Presenters stand with their posters to discuss their work with delegates and judges."),
  session(80, "workshop-session-1", "Workshop session 1", "workshop", "12:45", "13:30", "The first of three workshop sessions. Which workshops run in this session will be confirmed before the day."),
  session(90, "workshop-session-2", "Workshop session 2", "workshop", "13:30", "14:15", "The second of three workshop sessions. Which workshops run in this session will be confirmed before the day."),
  session(100, "afternoon-break", "Break", "break", "14:15", "14:40", "Afternoon refreshments in the Isaac Newton Building, in front of the café: tea, coffee, water, biscuits and bite-sized cakes. Then move to your next workshop."),
  session(110, "workshop-session-3", "Workshop session 3", "workshop", "14:40", "15:25", "The third of three workshop sessions. Which workshops run in this session will be confirmed before the day."),
  session(120, "closing-and-prizes", "Closing and prizes", "closing", "15:25", "15:50", "Prizes for the best oral and poster presentations, closing remarks and thanks.", { roomId: "room-main" }),
];

/** No speakers have been supplied yet. The UI shows labelled placeholders. */
export const seedSpeakers: Speaker[] = [];

/** Accepted oral and poster presenters come from accounts, so there are none without Supabase. */
export const seedStudentPresenters: StudentPresenter[] = [];
export const seedPresentations: Presentation[] = [];

export const seedWorkshops: Workshop[] = [
  {
    id: "w1",
    slug: "from-writing-to-publishing",
    number: 1,
    title: "Get Published: From First Draft to Accepted Paper",
    strapline: "Your research deserves readers.",
    summary: "An interactive session on turning your research into a published paper, from first draft to acceptance.",
    description: "This is a hands-on session, not a lecture. In small groups, you'll follow a piece of research from first draft to published paper: working out how a strong manuscript is structured, weighing up which journal suits the work, unpicking what happens in peer review and practising how to respond to reviewers. You'll leave with a realistic plan for publishing your own work, so bring your questions about any project you're working on.",
    topics: ["Manuscript structure", "Journal selection", "Peer review", "Publication strategy"],
    outcomes: [
      "Describe the standard structure of a research manuscript",
      "Weigh up factors when choosing a target journal",
      "Understand how peer review works and how to respond to reviewer comments",
      "Plan next steps for publishing your own work",
    ],
    audience: "Students with a project in progress or completed, and anyone considering their first publication.",
    facilitator: null,
    facilitatorBio: null,
    capacity: null,
    bookingEnabled: false,
    accent: "electric",
    motif: "manuscript",
    notes: null,
  },
  {
    id: "w2",
    slug: "digital-health-in-clinical-practice",
    number: 2,
    title: "Doctor for the Day: Clinical Cases Simulation",
    strapline: "Your team. Your patient. Your call.",
    summary: "Step into the shoes of the clinical team and work together to assess and treat patients in live, interactive simulations.",
    description: "A patient needs your help, and your team is on call. In this interactive simulation you'll work in groups to take on clinical cases as they unfold: assessing the patient, deciding what to do next and agreeing a plan together, under pressure. It's the closest thing to being the doctor in charge, in a setting where it's safe to make mistakes and learn from them. Expect to think on your feet, speak up in your team and leave more confident about managing patients.",
    topics: ["Simulated clinical cases", "Assessing an unwell patient", "Clinical decision-making", "Teamwork and communication"],
    outcomes: ["Use a structured approach to assess and manage a patient", "Make and justify clinical decisions as a team", "Communicate clearly within a clinical team", "Reflect on what went well and what you would do differently"],
    audience: "All delegates, in any year. No previous simulation experience is needed.",
    facilitator: null,
    facilitatorBio: null,
    capacity: null,
    bookingEnabled: false,
    accent: "cyan",
    motif: "pulse",
    notes: null,
  },
  {
    id: "w3",
    slug: "evidence-based-medicine-in-practice",
    number: 3,
    title: "Don't Believe the Headline: Spotting Research You Can Trust",
    strapline: "Read critically. Decide well.",
    summary: "Work through published research together and learn to tell a strong study from a weak one, a skill you'll use in journal clubs, exams and on the wards.",
    description: "Not every published study should change practice. In this interactive session you'll work through published research in groups, test how valid and relevant it is, and hunt for the biases that can mislead. Then you'll debate how the evidence should be weighed alongside clinical judgement and what matters most to the patient, and leave with a structured approach you can use on any paper.",
    topics: ["Critical appraisal", "Study design", "Bias and validity", "Applying evidence"],
    outcomes: [
      "Apply a structured approach to appraising a research paper",
      "Recognise common sources of bias",
      "Explain how evidence informs, but does not replace, clinical judgement",
    ],
    audience: "Students at any stage who want to read research with more confidence.",
    facilitator: null,
    facilitatorBio: null,
    capacity: null,
    bookingEnabled: false,
    accent: "violet",
    motif: "evidence",
    notes: null,
  },
  {
    id: "w4",
    slug: "building-a-competitive-clinical-portfolio",
    number: 4,
    title: "Stand Out: Building a Competitive Clinical Portfolio",
    strapline: "Record what you've done. Plan what comes next.",
    summary: "An interactive session on capturing your achievements, finding the right opportunities and building a portfolio that tells your story.",
    description: "A strong portfolio shows what you've done and where you're heading. In this interactive session you'll set up a simple way to record your achievements as you go, map out opportunities in research, teaching and leadership that match your interests, and practise presenting your experience clearly and honestly. Expect discussion, ideas from other students and plenty of time for your questions.",
    topics: ["Recording achievements", "Finding opportunities", "Academic portfolios", "Reflection"],
    outcomes: [
      "Set up a simple system for recording achievements",
      "Identify opportunities that match your interests",
      "Present your experience clearly and honestly",
    ],
    audience: "Students in any year, particularly those thinking about foundation and specialty applications.",
    facilitator: null,
    facilitatorBio: null,
    capacity: null,
    bookingEnabled: false,
    accent: "electric",
    motif: "portfolio",
    notes: null,
  },
  {
    id: "w5",
    slug: "digital-surgery-and-simulation",
    number: 5,
    title: "Theatre of the Future: Digital Surgery and Simulation",
    strapline: "Where surgical training meets technology.",
    summary: "An interactive look at how simulation and emerging digital tools are changing the way surgeons train and operate.",
    description: "From simulation-based training to new digital tools in theatre, technology is reshaping surgery. In this interactive session you'll explore how these tools are used in surgical education and practice, discuss what the evidence says about their benefits, and work out together how new technology should be judged before it reaches patients. Any hands-on demonstrations or equipment will be announced once confirmed by the facilitators.",
    topics: ["Simulation-based education", "Emerging surgical technology", "Skills assessment", "Evidence for new tools"],
    outcomes: [
      "Describe how simulation is used in surgical training",
      "Discuss the potential and limitations of emerging surgical technologies",
      "Consider how the impact of new surgical tools can be evaluated",
    ],
    audience: "Students with an interest in surgery, simulation or medical technology.",
    facilitator: null,
    facilitatorBio: null,
    capacity: null,
    bookingEnabled: false,
    accent: "cyan",
    motif: "simulation",
    notes: "Interactive demonstrations will be listed here if confirmed.",
  },
  {
    id: "w6",
    slug: "global-digital-health-inequalities",
    number: 6,
    title: "Left Offline: Global Digital Health Inequalities",
    strapline: "Who benefits from digital health, and who is left behind?",
    summary: "An interactive session on why the same technology can transform care for some people and shut others out, in the UK and around the world.",
    description: "Digital health can narrow inequalities or make them worse. In this interactive session you'll work in groups to explore how access, connectivity, digital literacy, income and the design of health systems decide who benefits from new technology, in the UK and globally. Then you'll put your heads together on what fairer digital health could look like.",
    topics: ["Digital exclusion", "Infrastructure and access", "Health systems", "Equitable design"],
    outcomes: [
      "Identify factors that influence access to digital healthcare",
      "Discuss how digital interventions can widen or reduce inequalities",
      "Consider principles for more equitable digital health",
    ],
    audience: "All delegates, especially those interested in public and global health.",
    facilitator: null,
    facilitatorBio: null,
    capacity: null,
    bookingEnabled: false,
    accent: "violet",
    motif: "globe",
    notes: null,
  },
];

export const seedAnnouncements: Announcement[] = [
  {
    id: "a-poster-deadline",
    title: "Poster submission deadline: Friday 13 November",
    body: "Accepted poster presenters should submit their posters by Friday 13 November 2026 and bring a printed copy on the day. Landscape and portrait are both accepted.",
    level: "important",
    audience: "public",
    pinned: true,
    publishedAt: "2026-11-09T09:00:00Z",
  },
];

export const seedFaqs: Faq[] = [
  {
    id: "f1",
    question: "When and where is INSPIRE 2026?",
    answer:
      "Saturday 21 November 2026 at Lincoln Medical School, University of Lincoln. Session times will be published on the programme page once confirmed.",
    category: "Conference",
  },
  {
    id: "f2",
    question: "Who is the conference for?",
    answer:
      "Medical students, aspiring clinician-researchers, early-career researchers, academic clinicians and healthcare innovators. You do not need research experience to attend.",
    category: "Conference",
  },
  {
    id: "f3",
    question: "How do I register?",
    answer:
      "Registration details are published on the Conference 2026 page. The current registration status is always shown there.",
    category: "Registration",
  },
  {
    id: "f4",
    question: "What do poster presenters need to do?",
    answer:
      "Accepted presenters should submit their poster by Friday 13 November 2026 and bring a printed copy to the conference. Landscape and portrait orientations are both accepted.",
    category: "Research",
  },
  {
    id: "f5",
    question: "Do I need to choose workshops in advance?",
    answer:
      "Workshop allocation details will be confirmed by the conference team. You can explore all six workshops now and save the ones you are interested in to your agenda.",
    category: "Workshops",
  },
  {
    id: "f6",
    question: "I have an access requirement. Who should I contact?",
    answer:
      "Please contact the team using the accessibility enquiry option on the contact page as early as possible, so arrangements can be made before the day.",
    category: "Accessibility",
  },
  {
    id: "f7",
    question: "Is food provided?",
    answer:
      "Yes. Everything is served in the Isaac Newton Building, in front of the café: tea, coffee, water and breakfast pastries from 8:00 to 9:00; tea, coffee and water from 9:45 to 10:00; lunch from 11:30 to 12:45 (a sandwich or wrap, crisps and fruit, with tea, coffee and juices); and tea, coffee, water, biscuits and bite-sized cakes from 14:15 to 14:40. Tell us about any dietary needs when you register.",
    category: "On the day",
  },
  {
    id: "f8",
    question: "Where do I go when I arrive?",
    answer:
      "Go to the registration desk in the Isaac Newton Building (INB) to collect your badge. Sessions run in INB and the Ross Lucas Medical Sciences Building (LMS) next door, and A1 signs outside point the way between the two.",
    category: "On the day",
  },
  {
    id: "f9",
    question: "Is there a prayer room?",
    answer:
      "Yes. A quiet room in the Ross Lucas Medical Sciences Building (LMS) is set aside for prayer and reflection, with signs on the day. Ask at the registration desk if you can't find it.",
    category: "On the day",
  },
];

/** No opportunities have been supplied. The hub shows an empty state. */
export const seedOpportunities: Opportunity[] = [];

/** No approved media has been supplied. The gallery shows an empty state. */
export const seedGallery: GalleryAsset[] = [];

/**
 * Participating medical school community as described by the organisers.
 * Relationship labels describe student participation only, not endorsement.
 */
export const seedPartners: Partner[] = [
  { id: "p-lincoln", name: "Lincoln Medical School", logoUrl: null, url: null, relationship: "2026 host medical school" },
  { id: "p-leicester", name: "Leicester", logoUrl: null, url: null, relationship: "Participating student community" },
  { id: "p-nottingham", name: "Nottingham", logoUrl: null, url: null, relationship: "Participating student community" },
  { id: "p-east-anglia", name: "East Anglia", logoUrl: null, url: null, relationship: "Participating student community" },
];

/** The 2026 sponsors. More are added on the Sponsors page of the dashboard. */
export const seedSponsors: Sponsor[] = [
  {
    id: "sp-rcpsg",
    name: "Royal College of Physicians and Surgeons of Glasgow",
    contribution: "Materials for delegates and 2 × £25 Amazon vouchers",
    description: "The Royal College supports doctors, surgeons, dentists and allied professionals through training, examinations and professional development.",
    url: "https://rcpsg.ac.uk",
    logoUrl: null,
    onCard: true,
  },
  {
    id: "sp-geeky-medics",
    name: "Geeky Medics",
    contribution: "2 × 12-month Clinical Skills Plan subscriptions",
    description: "Clinical skills, OSCE and revision resources used by medical students and doctors around the world.",
    url: "https://geekymedics.com",
    logoUrl: null,
    onCard: true,
  },
];

/** Committee profiles are added through the admin dashboard. */
export const seedCommittee: CommitteeMember[] = [
  { id: "c-nadhisha", name: "Nadhisha", role: "President", group: "executive", contributions: null, team: null, institution: null, bio: null, photoUrl: "/committee/nadhisha.webp", links: [] },
  { id: "c-nevin", name: "Nevin", role: "Vice-President", group: "executive", contributions: null, team: null, institution: null, bio: null, photoUrl: "/committee/nevin.webp", links: [] },
  { id: "c-abeeraam", name: "Abeeraam", role: "Treasurer", group: "executive", contributions: null, team: null, institution: null, bio: null, photoUrl: "/committee/abeeraam.webp", links: [] },
  { id: "c-faiza", name: "Faiza", role: "Education Secretary", group: "executive", contributions: null, team: null, institution: null, bio: null, photoUrl: "/committee/faiza.webp", links: [] },
  { id: "c-haneen", name: "Haneen", role: "Operations Secretary", group: "executive", contributions: null, team: null, institution: null, bio: null, photoUrl: "/committee/haneen.webp", links: [] },
];

/**
 * Only verified milestones are listed, newest first. Each earlier entry is
 * backed by a public source (listed in the comment above it). Years with no
 * public record yet (2014 to 2017, 2021, 2024 and 2025) are left out.
 */
export const seedTimeline: TimelineEvent[] = [
  {
    id: "t-2026",
    year: "2026",
    title: "INSPIRE comes to Lincoln",
    description:
      "The 2026 conference, Digital Health: From Innovation to Evidence, is hosted at Lincoln Medical School in collaboration with the participating medical school community.",
  },
  // Host confirmed by the INSPIRE committee (Nevin, December 2026); no public record found.
  { id: "t-2025", year: "2025", title: "Back to Norwich", description: "The University of East Anglia hosted the 2025 conference in Norwich, the last stop in the rotation before INSPIRE came to Lincoln in 2026." },
  // Host confirmed by the INSPIRE committee (Nevin, December 2026); no public record found.
  { id: "t-2024", year: "2024", title: "Nottingham's turn", description: "The University of Nottingham hosted the 2024 conference, taking its turn in the rotation between the partner medical schools that has run since INSPIRE began." },
  // https://app.medall.org/event-listings/inspire-conference-2023 (Grand Hotel dinner)
  // https://app.medall.org/c/leicester-inspire ("this year it is in Leicester")
  {
    id: "t-2023",
    year: "2023",
    title: "Leicester: four universities, one conference",
    description:
      "Leicester hosted the INSPIRE Conference on 18 November 2023, run by a collaboration of the Universities of Leicester, Nottingham, Lincoln and East Anglia. It was free for medical students of every year group, with oral and poster presentations, workshops, keynote speakers and prizes, followed by a three-course dinner at the Grand Hotel in Leicester.",
  },
  // https://stayhappening.com/e/national-medical-research-conference-2022-E2ISUXREDA1
  {
    id: "t-2022",
    year: "2022",
    title: "Back in Norwich",
    description:
      "UEA INSPIRE organised the National Medical Research Conference on 12 November 2022 at the School of Health Sciences, University of East Anglia, on the Norwich Research Park.",
  },
  // https://allevents.in/nottingham/inspire-national-medical-research-conference-2020/200020188352712
  {
    id: "t-2020",
    year: "2020",
    title: "Nottingham hosts",
    description:
      "The INSPIRE National Medical Research Conference 2020 was hosted by the University of Nottingham on 7 November 2020.",
  },
  // http://lumrs.co.uk/inspire_conference/ and https://www.youtube.com/watch?v=yNeHGi6LQD0
  {
    id: "t-2019",
    year: "2019",
    title: "Medical Technology of Tomorrow",
    description:
      "Leicester Medical School hosted the 7th INSPIRE National Medical Research Conference on 9 November 2019, on the theme Medical Technology of Tomorrow. Keynotes came from Professor Khalida Ismail (King's College London), Professor Mamas Mamas (Keele University) and Professor Liam Grover (University of Birmingham). The conference was by then drawing more than 200 delegates each year.",
  },
  // https://inspirenorwich.wordpress.com/inspire-nmrc-2018/
  {
    id: "t-2018",
    year: "2018",
    title: "A national conference",
    description:
      "The 6th annual conference, renamed the INSPIRE National Medical Research Conference, was held at the University of East Anglia in Norwich on 3 November 2018, with a limited number of places for students from other medical schools. Prizes went to the best plenary talk, the best oral talk in each category and the best poster.",
  },
  // http://lumrs.co.uk/inspire_conference/ and https://acmedsci.ac.uk/more/case-studies/inspire/leicester-medical-school
  {
    id: "t-2013",
    year: "2013",
    title: "Where it began",
    description:
      "The medical research societies of Leicester, Nottingham and East Anglia founded the East Midlands Student Research Conference so that medical students could share their research. Hosted in turn by Leicester, Nottingham and Norwich medical schools, each conference brought together up to 150 students to present oral and poster work and hear from senior clinical scientists.",
  },
];

/** Reputable, freely available external resources. Links point to the publishers. */
export const seedResources: Resource[] = [
  {
    id: "r-equator",
    title: "EQUATOR Network reporting guidelines",
    category: "Writing & reporting",
    summary: "The central library of reporting guidelines such as CONSORT, STROBE and PRISMA, useful when structuring an abstract or manuscript.",
    url: "https://www.equator-network.org/",
    isExample: false,
  },
  {
    id: "r-casp",
    title: "CASP critical appraisal checklists",
    category: "Critical appraisal",
    summary: "Structured checklists for appraising randomised trials, cohort studies, systematic reviews and more.",
    url: "https://casp-uk.net/casp-tools-checklists/",
    isExample: false,
  },
  {
    id: "r-cochrane",
    title: "Cochrane Handbook for Systematic Reviews of Interventions",
    category: "Research methods",
    summary: "The standard reference for planning and conducting systematic reviews.",
    url: "https://training.cochrane.org/handbook",
    isExample: false,
  },
  {
    id: "r-nihr",
    title: "NIHR Academy",
    category: "Research careers",
    summary: "Information on research training and career pathways supported by the National Institute for Health and Care Research.",
    url: "https://www.nihr.ac.uk/career-development",
    isExample: false,
  },
];

/** Approved, consented research is published here by administrators. */
export const seedShowcase: ShowcaseItem[] = [];

/**
 * Campus map places. Coordinates are only included where they come from a
 * published source (OpenStreetMap data, or Wikipedia for The Engine Shed and
 * Lincoln Performing Arts Centre). Everything else is listed without a pin until
 * the team sets its location in Admin, Map places.
 */
export const seedMapPlaces: MapPlace[] = [
  {
    id: "place-inb",
    slug: "inb",
    name: "Isaac Newton Building",
    code: "INB",
    kind: "venue",
    description: "The main INSPIRE venue: the registration desk, all food and drinks (in front of the café), the INB0114 Lecture Theatre and the first group of oral presentations (five speakers).",
    lat: 53.226757,
    lng: -0.548265,
    parentId: null,
    roomId: "room-inb",
    directions: null,
    locationConfirmed: true,
  },
  {
    id: "place-lms",
    slug: "lms",
    name: "Ross Lucas Medical Sciences Building",
    code: "LMS",
    kind: "venue",
    description: "Home of Lincoln Medical School. The second group of oral presentations is in LMS0005, with workshops in the other booked rooms. A1 signs outside point the way from the Isaac Newton Building.",
    lat: 53.227703,
    lng: -0.549729,
    parentId: null,
    roomId: null,
    directions: null,
    locationConfirmed: true,
  },
  {
    id: "place-registration",
    slug: "registration",
    name: "Registration desk and catering",
    code: null,
    kind: "room",
    description:
      "Check in here when you arrive. All food and drinks are served here, in front of the café: breakfast 8:00 to 9:00, a mid-morning break 9:45 to 10:00, lunch 11:30 to 12:45 and afternoon refreshments 14:15 to 14:40.",
    lat: null,
    lng: null,
    parentId: "place-inb",
    roomId: null,
    directions: "In the Isaac Newton Building, in front of the café. Follow the INSPIRE signs and volunteers on arrival.",
    locationConfirmed: true,
  },
  {
    id: "place-main-theatre",
    slug: "main-theatre",
    name: "INB0114 Lecture Theatre",
    code: "INB0114",
    kind: "room",
    description: "Welcome, keynotes and closing.",
    lat: null,
    lng: null,
    parentId: "place-inb",
    roomId: "room-main",
    directions: null,
    locationConfirmed: true,
  },
  {
    id: "place-lms005",
    slug: "lms005",
    name: "LMS0005",
    code: "LMS0005",
    kind: "room",
    description: "Oral presentations, second group (four speakers). Ground floor.",
    lat: null,
    lng: null,
    parentId: "place-lms",
    roomId: "room-lms005",
    directions: null,
    locationConfirmed: true,
  },
  {
    id: "place-inb0113",
    slug: "inb0113",
    name: "INB0113 Atrium",
    code: "INB0113",
    kind: "room",
    description: "Booked for INSPIRE 2026.",
    lat: null,
    lng: null,
    parentId: "place-inb",
    roomId: "room-inb0113",
    directions: null,
    locationConfirmed: true,
  },
  ...["LMS0008", "LMS0011", "LMS2002", "LMS2003", "LMS2004", "LMS2005", "LMS2006", "LMS2007", "LMS2008", "LMS2009", "LMS2011"].map(
    (code): MapPlace => ({
      id: `place-${code.toLowerCase()}`,
      slug: code.toLowerCase(),
      name: code,
      code,
      kind: "room",
      description: `Booked for INSPIRE 2026. ${code.charAt(3) === "0" ? "Ground floor" : "Second floor"}.`,
      lat: null,
      lng: null,
      parentId: "place-lms",
      roomId: `room-${code.toLowerCase()}`,
      directions: null,
      locationConfirmed: true,
    }),
  ),
  {
    id: "place-prayer-room",
    slug: "prayer-room",
    name: "Prayer room",
    code: null,
    kind: "room",
    description: "A quiet room for prayer and reflection, in one of the spare LMS rooms. Signs on the day show the way.",
    lat: null,
    lng: null,
    parentId: "place-lms",
    roomId: null,
    directions: "Ask at the registration desk or follow the prayer room signs in the Ross Lucas building.",
    locationConfirmed: false,
  },
  {
    id: "place-minerva",
    slug: "minerva",
    name: "Minerva Building",
    code: "MB",
    kind: "building",
    description: "The University's main administration building, beside Brayford Pool.",
    lat: 53.228584,
    lng: -0.5478345,
    parentId: null,
    roomId: null,
    directions: null,
    locationConfirmed: true,
  },
  {
    id: "place-bridge-house",
    slug: "bridge-house",
    name: "Bridge House",
    code: "BH",
    kind: "building",
    description: "University building on the north-west side of campus.",
    lat: 53.229755,
    lng: -0.55056095,
    parentId: null,
    roomId: null,
    directions: null,
    locationConfirmed: true,
  },
  {
    id: "place-sarah-swift",
    slug: "sarah-swift",
    name: "Sarah Swift Building",
    code: "SSB",
    kind: "building",
    description: "Academic building on the east side of campus.",
    lat: 53.226868,
    lng: -0.5437877,
    parentId: null,
    roomId: null,
    directions: null,
    locationConfirmed: true,
  },
  {
    id: "place-joseph-banks",
    slug: "joseph-banks",
    name: "Joseph Banks Laboratories",
    code: "JBL",
    kind: "building",
    description: "Science laboratories on the west side of campus.",
    lat: 53.227118,
    lng: -0.555257,
    parentId: null,
    roomId: null,
    directions: null,
    locationConfirmed: true,
  },
  {
    id: "place-engine-shed",
    slug: "engine-shed",
    name: "The Engine Shed",
    code: null,
    kind: "landmark",
    description: "The University's live music and events venue, a useful landmark at the east end of campus.",
    lat: 53.22726,
    lng: -0.54529,
    parentId: null,
    roomId: null,
    directions: null,
    locationConfirmed: true,
  },
  {
    id: "place-lpac",
    slug: "performing-arts-centre",
    name: "Lincoln Performing Arts Centre",
    code: "PA",
    kind: "landmark",
    description: "Theatre and performance venue on campus.",
    lat: 53.228889,
    lng: -0.549444,
    parentId: null,
    roomId: null,
    directions: null,
    locationConfirmed: true,
  },
  // Around town: where most delegates arrive, and the city's best-known sight.
  {
    id: "place-lincoln-station",
    slug: "lincoln-station",
    name: "Lincoln Central railway station",
    code: "RAIL",
    kind: "landmark",
    description:
      "Lincoln's railway station, in the city centre. Trains run from London King's Cross (direct, or change at Newark), Nottingham and Sheffield. Campus is under 10 minutes away on foot.",
    lat: 53.22628,
    lng: -0.53963,
    parentId: null,
    roomId: null,
    directions: "Leave by the main entrance on St Mary's Street and head west towards the Brayford Pool waterfront.",
    locationConfirmed: true,
  },
  {
    id: "place-lincoln-bus-station",
    slug: "lincoln-bus-station",
    name: "Lincoln Central bus station",
    code: "BUS",
    kind: "landmark",
    description: "The city's main bus station, beside the railway station. Local and regional buses and coaches stop here. Campus is about 10 minutes away on foot.",
    lat: 53.22632,
    lng: -0.53791,
    parentId: null,
    roomId: null,
    directions: null,
    locationConfirmed: true,
  },
  {
    id: "place-lincoln-cathedral",
    slug: "lincoln-cathedral",
    name: "Lincoln Cathedral",
    code: "CATH",
    kind: "landmark",
    description:
      "Lincoln's medieval cathedral, at the top of the hill in the old city. About 25 minutes from campus on foot, the last part up Steep Hill. Worth a visit if you have time before or after the conference.",
    lat: 53.23426,
    lng: -0.53625,
    parentId: null,
    roomId: null,
    directions: null,
    locationConfirmed: true,
  },
  // Things to see in Lincoln, for delegates with time before or after the day.
  {
    id: "place-lincoln-castle",
    slug: "lincoln-castle",
    name: "Lincoln Castle",
    code: "CAST",
    kind: "landmark",
    description:
      "Built by William the Conqueror in 1068. Walk the medieval walls for views across the city, and see one of the four surviving copies of the 1215 Magna Carta. Paid entry.",
    lat: 53.23457,
    lng: -0.539708,
    parentId: null,
    roomId: null,
    directions: null,
    locationConfirmed: true,
  },
  {
    id: "place-bishops-palace",
    slug: "bishops-palace",
    name: "Lincoln Medieval Bishop's Palace",
    code: "PAL",
    kind: "landmark",
    description:
      "The ruins of the medieval palace of the Bishops of Lincoln, just south of the cathedral, with terraced gardens and views over the lower city. Run by English Heritage.",
    lat: 53.233002,
    lng: -0.53645,
    parentId: null,
    roomId: null,
    directions: null,
    locationConfirmed: true,
  },
  {
    id: "place-steep-hill",
    slug: "steep-hill",
    name: "Steep Hill",
    code: "HILL",
    kind: "landmark",
    description:
      "The cobbled street that climbs from the city centre to the Cathedral Quarter, lined with independent shops, tearooms and some of England's oldest houses. It lives up to its name.",
    lat: 53.2332,
    lng: -0.5385,
    parentId: null,
    roomId: null,
    directions: null,
    locationConfirmed: true,
  },
  {
    id: "place-jews-house",
    slug: "jews-house",
    name: "Jew's House",
    code: "JH",
    kind: "landmark",
    description:
      "One of the oldest town houses in England still in use, built in the 12th century, near the foot of Steep Hill.",
    lat: 53.232168,
    lng: -0.538771,
    parentId: null,
    roomId: null,
    directions: null,
    locationConfirmed: true,
  },
  {
    id: "place-newport-arch",
    slug: "newport-arch",
    name: "Newport Arch",
    code: "ARCH",
    kind: "landmark",
    description:
      "A 3rd-century Roman gateway at the north end of Bailgate, and the only Roman arch in Britain that traffic still drives through.",
    lat: 53.237247,
    lng: -0.538044,
    parentId: null,
    roomId: null,
    directions: null,
    locationConfirmed: true,
  },
  {
    id: "place-lincoln-museum",
    slug: "lincoln-museum",
    name: "Lincoln Museum and Usher Gallery",
    code: "MUS",
    kind: "landmark",
    description:
      "The city's museum of archaeology and history, with the Usher Gallery's art collection next door, on Danes Terrace below the cathedral. Free entry.",
    lat: 53.231854,
    lng: -0.537428,
    parentId: null,
    roomId: null,
    directions: null,
    locationConfirmed: true,
  },
  {
    id: "place-lincoln-arboretum",
    slug: "lincoln-arboretum",
    name: "Lincoln Arboretum",
    code: "ARB",
    kind: "landmark",
    description:
      "A Victorian park opened in 1872, with a lake, a bandstand and terraced walks up the hillside. Free to visit.",
    lat: 53.231176,
    lng: -0.526834,
    parentId: null,
    roomId: null,
    directions: null,
    locationConfirmed: true,
  },
  {
    id: "place-high-bridge",
    slug: "high-bridge",
    name: "High Bridge",
    code: "BRG",
    kind: "landmark",
    description:
      "A medieval bridge over the River Witham from about 1160, with Tudor timber-framed shops on top: the oldest bridge in Britain that still has buildings on it.",
    lat: 53.228543,
    lng: -0.540812,
    parentId: null,
    roomId: null,
    directions: null,
    locationConfirmed: true,
  },
  {
    id: "place-stonebow",
    slug: "stonebow",
    name: "Stonebow and Guildhall",
    code: "GATE",
    kind: "landmark",
    description:
      "The Tudor gateway over the High Street, with the city's Guildhall above it, where Lincoln's council still meets.",
    lat: 53.229231,
    lng: -0.540474,
    parentId: null,
    roomId: null,
    directions: null,
    locationConfirmed: true,
  },
  {
    id: "place-museum-of-lincolnshire-life",
    slug: "museum-of-lincolnshire-life",
    name: "Museum of Lincolnshire Life",
    code: "LIFE",
    kind: "landmark",
    description:
      "The story of everyday life in the county, from shops and trades to farming and war, in a 19th-century barracks on Burton Road.",
    lat: 53.23784,
    lng: -0.544978,
    parentId: null,
    roomId: null,
    directions: null,
    locationConfirmed: true,
  },
  {
    id: "place-ellis-mill",
    slug: "ellis-mill",
    name: "Ellis Mill",
    code: "MILL",
    kind: "landmark",
    description:
      "A working windmill from 1798, the last of the many that once lined the ridge above the city. Check opening times before you go.",
    lat: 53.238161,
    lng: -0.546674,
    parentId: null,
    roomId: null,
    directions: null,
    locationConfirmed: true,
  },
];
