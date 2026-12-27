import type { Monaco } from '@monaco-editor/react';

let registered = false;

/** Register a basic Mermaid language (Monarch tokenizer) with Monaco, once. */
export function registerMermaidLanguage(monaco: Monaco): void {
  if (registered) return;
  registered = true;
  monaco.languages.register({ id: 'mermaid', aliases: ['Mermaid'], extensions: ['.mmd'] });
  monaco.languages.setLanguageConfiguration('mermaid', {
    comments: { lineComment: '%%' },
    brackets: [
      ['{', '}'],
      ['[', ']'],
      ['(', ')'],
    ],
    autoClosingPairs: [
      { open: '{', close: '}' },
      { open: '[', close: ']' },
      { open: '(', close: ')' },
      { open: '"', close: '"' },
    ],
  });
  monaco.languages.setMonarchTokensProvider('mermaid', {
    keywords: [
      'flowchart',
      'graph',
      'sequenceDiagram',
      'classDiagram',
      'stateDiagram-v2',
      'stateDiagram',
      'erDiagram',
      'journey',
      'userJourney',
      'gantt',
      'pie',
      'quadrantChart',
      'requirementDiagram',
      'gitGraph',
      'mindmap',
      'timeline',
      'sankey-beta',
      'xychart-beta',
      'block-beta',
      'packet-beta',
      'architecture-beta',
      'kanban',
      'radar-beta',
      'participant',
      'actor',
      'create',
      'destroy',
      'activate',
      'deactivate',
      'note',
      'over',
      'loop',
      'alt',
      'else',
      'opt',
      'par',
      'and',
      'critical',
      'option',
      'break',
      'rect',
      'end',
      'autonumber',
      'subgraph',
      'direction',
      'class',
      'classDef',
      'click',
      'style',
      'linkStyle',
      'section',
      'title',
      'dateFormat',
      'axisFormat',
      'excludes',
      'commit',
      'branch',
      'checkout',
      'merge',
      'cherry-pick',
      'state',
      'as',
    ],
    directions: ['TB', 'TD', 'BT', 'RL', 'LR'],
    tokenizer: {
      root: [
        [/%%.*$/, 'comment'],
        [/"[^"]*"/, 'string'],
        [/\|[^|]*\|/, 'string'],
        [/(-->|---|-\.->|-\.-|==>|===|<-->|-->|->>|-->>|--x|--\)|-\.-x|::|--)/, 'operator'],
        [
          /[A-Za-z_][\w-]*/,
          { cases: { '@keywords': 'keyword', '@directions': 'type', '@default': 'variable' } },
        ],
        [/\b\d+(\.\d+)?\b/, 'number'],
        [/[[\](){}]/, 'delimiter'],
      ],
    },
  });
}

export const DEFAULT_DIAGRAM_NAME = 'Dockflow architecture';

export const DEFAULT_DIAGRAM_CODE = `flowchart LR
    subgraph Client["Client (Mac browser)"]
        UI["React 19 + shadcn shell"]
        Dock["Dockview panels"]
        Monaco["Monaco editor"]
        Xterm["xterm.js terminal"]
    end
    subgraph VM["Muse VM"]
        Dev["Rsbuild dev server :5173"]
        API["Bun API :3001"]
        TRPC["tRPC routers"]
        Auth["Better Auth"]
        Watch["@parcel/watcher"]
        PTY["Bun PTY shell"]
    end
    subgraph Data["Data"]
        PG[("PostgreSQL (embedded)")]
        Files["Project files"]
        Git["Git (simple-git + dugite)"]
    end
    UI --> Dock
    Dock --> Monaco
    Dock --> Xterm
    UI -->|"HMR + /api proxy"| Dev
    Dev --> API
    API --> TRPC
    API --> Auth
    TRPC --> PG
    TRPC --> Files
    TRPC --> Git
    Watch -->|"live invalidation"| UI
    Xterm -->|"WebSocket"| PTY
`;

export const MERMAID_TEMPLATES: Array<{ name: string; code: string }> = [
  {
    name: 'Flowchart',
    code: `flowchart TD
    Start([Start]) --> Decision{Works?}
    Decision -->|Yes| Ship[Ship it]
    Decision -->|No| Fix[Fix it]
    Fix --> Decision
    Ship --> End([Done])
`,
  },
  {
    name: 'Sequence',
    code: `sequenceDiagram
    actor User
    participant UI as Dockflow UI
    participant API as Bun API
    participant DB as PostgreSQL
    User->>UI: Open Database panel
    UI->>API: tRPC db.tables
    API->>DB: information_schema query
    DB-->>API: tables
    API-->>UI: JSON
    UI-->>User: Render grid
`,
  },
  {
    name: 'Class diagram',
    code: `classDiagram
    class Panel {
        +string id
        +string title
        +open()
        +close()
    }
    class DatabasePanel {
        +runQuery(sql)
    }
    class MermaidPanel {
        +render(code)
    }
    Panel <|-- DatabasePanel
    Panel <|-- MermaidPanel
`,
  },
  {
    name: 'ER diagram',
    code: `erDiagram
    USER ||--o{ DIAGRAM : owns
    USER ||--o| USER_SETTINGS : has
    USER ||--o| LAYOUT : has
    USER {
        text id PK
        text email
        text name
    }
    DIAGRAM {
        serial id PK
        text user_id FK
        text name
        text code
    }
`,
  },
  {
    name: 'State diagram',
    code: `stateDiagram-v2
    [*] --> SignedOut
    SignedOut --> SigningIn: submit
    SigningIn --> SignedIn: success
    SigningIn --> SignedOut: failure
    SignedIn --> SignedOut: sign out
    SignedIn --> [*]
`,
  },
  {
    name: 'Gantt',
    code: `gantt
    title Dockflow roadmap
    dateFormat YYYY-MM-DD
    section Panels
    Database client :done, db, 2026-12-27, 1d
    Settings panel  :active, set, 2026-12-27, 2d
    Mermaid editor  :mer, after set, 2d
    section Later
    Social login    :soc, 2027-01-05, 3d
`,
  },
  {
    name: 'Pie chart',
    code: `pie title Time spent
    "Building" : 55
    "Debugging" : 25
    "Waiting on restarts" : 20
`,
  },
  {
    name: 'Mindmap',
    code: `mindmap
  root((Dockflow))
    Panels
      Files
      Git
      Database
      Mermaid
    Stack
      Rsbuild
      Bun
      Postgres
    Auth
      Email
      GitHub
      Google
`,
  },
  {
    name: 'Git graph',
    code: `gitGraph
    commit id: "scaffold"
    branch feature
    checkout feature
    commit id: "database tab"
    commit id: "settings"
    checkout main
    merge feature
    commit id: "release"
`,
  },
  {
    name: 'User journey',
    code: `journey
    title Morning with Dockflow
    section Open
      Load live client: 5: Patrik
      Sign in: 4: Patrik
    section Work
      Edit files: 5: Patrik
      Run SQL: 4: Patrik
      Draw diagram: 5: Patrik
`,
  },
];
