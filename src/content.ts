// Keep file paths relative to public/. Null values hide optional links and media.
export const asset = (file: string) => (process.env.NEXT_PUBLIC_BASE ?? '') + '/' + file
export const profile = {
  name: 'Adithyakrishna Arunkumar',
  preferred: 'Adi',
  surname: 'Arunkumar',
  location: 'Victoria, BC',
  timeZone: 'America/Vancouver',
  available: true,
  intro:
    'I build software for everyday workflows, from reviewing invoices to running a kitchen. I studied computer science and business at UVic.',
  bio: 'I’m Adithyakrishna Arunkumar, or Adi for short. I’m based in Victoria, British Columbia.',
  story:
    'I like working on the moments when software has to make a decision. Should an invoice go to review? Did the kitchen already receive that order? My business minor helps me think about what those decisions mean for the person on the other side of the screen.',
  education: 'University of Victoria',
  program: 'BSc Computer Science · Business minor',
  status: 'Final exams completed',
  focus:
    'I’m looking for an entry-level role in software development, technical business analysis, IT systems, application support, or quality assurance.',
  email: 'adithyakrishna10000@gmail.com' as string | null,
  github: 'https://github.com/akaAdiArun',
  linkedin: 'https://www.linkedin.com/in/adithyakrishnaa/' as string | null,
  resume: null as string | null,
  portrait: null as string | null,
  experience: [] as { role: string; organization: string; period: string }[],
}

export const skills = [
  { title: 'Programming', tools: 'Python, Java, C, C++, JavaScript, TypeScript, SQL' },
  { title: 'Applications', tools: 'React, HTML, CSS, FastAPI, PostgreSQL, Docker' },
  { title: 'Testing & data', tools: 'Playwright, pytest, OCR, model evaluation' },
]

export type Project = {
  slug: string
  title: string
  subtitle?: string
  category: string
  summary: string
  tools: string[]
  image?: string
  alt: string
  repo?: string
  demo?: { label: string; href: string }
  credit?: string
  sections: [string, string][]
}

export const projects: Project[] = [
  {
    slug: 'matchline',
    title: 'Matchline',
    category: 'AI-assisted reconciliation',
    summary: 'Checking supplier invoices against purchase orders and delivery records, one line at a time.',
    tools: ['Python', 'Qwen3-VL', 'Tesseract'],
    image: 'matchline.png',
    alt: 'Matchline highlights a short delivery of 40 units on a sample invoice.',
    repo: 'https://github.com/akaAdiArun/matchline',
    demo: { label: 'Recorded demo', href: 'https://akaadiarun.github.io/matchline/demo/' },
    sections: [
      [
        'The missing 40 units',
        'A supplier bills for 100 units. The purchase order says 100, too. Only the delivery record shows that 60 arrived. Matchline brings all three documents together and flags the 40-unit gap for review.',
      ],
      [
        'Reading and checking',
        'The vision model reads fields from a scan. Python then checks the item, quantity, and price against the other records. The rules stay the same when the reader changes. If a required value is unreadable, the invoice goes to review.',
      ],
      [
        'Accuracy and speed',
        'On 12 synthetic invoices, Qwen3-VL-2B produced 11 correct decisions. Tesseract with a parser produced 7. The median time from scan to decision was 617 ms with Qwen and 137 ms with Tesseract. This small benchmark measures the sample layouts only.',
      ],
    ],
  },
  {
    slug: 'particles',
    title: 'Particles',
    category: 'Collaborative reading app',
    demo: { label: 'Visit website', href: 'https://particles-club.pages.dev/' },
    summary:
      'Track your reading progress, keep a personal journal, and share reflections with your reading group. Particles works offline and syncs when you reconnect.',
    tools: ['Full-stack application', 'Authentication', 'Offline sync'],
    alt: 'Illustrative reading progress and empty journal controls with synthetic data.',
    sections: [
      [
        'Reading together',
        'A reading group can share a book without everyone moving at the same pace. Particles combines individual reading progress with a space for readers to reflect together.',
      ],
      [
        'Two kinds of journal',
        'Authentication gives each reader an account. Readers can use a private journal for personal reflections and a shared journal for discussion with the group.',
      ],
      [
        'Away from a connection',
        'Readers can use Particles offline. When the connection returns, the app synchronizes changes with its database so readers can pick up where they left off.',
      ],
    ],
  },
  {
    slug: 'rushboard',
    title: 'RushBoard',
    category: 'Full-stack development',
    summary:
      'A kitchen ticket system that routes each item to its station and keeps repeat submissions safe.',
    tools: ['React', 'TypeScript', 'FastAPI', 'PostgreSQL', 'Docker'],
    image: 'rushboard.png',
    alt: 'RushBoard handoff screen with separate cooking and ready-for-pickup tickets.',
    repo: 'https://github.com/akaAdiArun/rushboard',
    demo: { label: 'Browser demo', href: 'https://akaadiarun.github.io/rushboard/' },
    sections: [
      [
        'One order, two stations',
        'A burger and fries arrive on one ticket. The grill sees the burger, the fryer sees the fries, and handoff waits until both are done. FastAPI assigns the station for each item and checks that only that station can finish it.',
      ],
      [
        'What if the receipt gets lost?',
        'The cashier saves a unique key with the cart before sending it. PostgreSQL records that key with the ticket. Retrying the same cart returns the original receipt, while reusing the key with a changed order raises a conflict.',
      ],
      [
        'Testing the handoff',
        'The API suite covers eight concurrent submissions with the same key. A browser test drops the response after the order is saved and retries after a reload. The public demo stores tickets in the browser. The database-backed flow runs locally with Docker Compose.',
      ],
    ],
  },
  {
    slug: 'push-vs-pull',
    title: 'Push vs Pull',
    subtitle: 'Keeping P2P Data Synchronized',
    category: 'UVic · Team research',
    summary:
      'A University of Victoria team study of how quickly peer-to-peer updates travel and what they cost.',
    tools: ['CSC 466', 'Distributed systems', 'TCP'],
    alt: 'Illustration of an eight-peer ring comparing immediate forwarding with timed polling.',
    repo: 'https://github.com/Rahilyw/csc466-push-vs-pull',
    credit:
      'University of Victoria · CSC 466 · Fall 2026. A team project by Rahil Wijeyesekera, Hamzah Banday, Prabhnoor Singh, and Adithyakrishna Arunkumar.',
    sections: [
      [
        'One change, many copies',
        'When someone checks off a shared task, how long does it take for every peer to catch up? Our team compared two approaches. Push forwards each new version immediately. Pull asks neighbours for newer versions on a timer.',
      ],
      [
        'A repeatable experiment',
        'We connected peers in rings of 4, 8, and 16, then varied the update rate, network delay, and polling interval. Each peer communicated with its neighbours over TCP. All 160 measured runs converged, with 58,560 propagation samples.',
      ],
      [
        'The cost of waiting',
        'Across all 60 matched eight-peer pairs, push had lower 95th-percentile latency and sent fewer application bytes. It used fewer messages in 50 pairs. In this workload, long polling intervals could save messages at the cost of slower updates. The study did not test peers disconnecting and rejoining.',
      ],
    ],
  },
]
