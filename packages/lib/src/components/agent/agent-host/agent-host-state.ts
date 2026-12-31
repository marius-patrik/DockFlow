import type {
  AgentApi,
  AgentClient,
  AgentClientMutation,
  AgentClientQuery,
  AgentContextBus,
  AgentContextBusState,
  AgentHost,
  AgentQueryProcedure,
} from '@dockflow/lib/components/agent/agent-host/agent-host-types';

/** Unregistered query: pending forever is wrong, so it errors typed. */
function unregisteredQuery<Input, Output>(): AgentQueryProcedure<Input, Output> {
  return {
    queryOptions: () => ({
      queryKey: ['agent-host-unregistered'],
      queryFn: async (): Promise<Output> => {
        throw new Error('Agent host is not registered');
      },
    }),
    queryKey: () => ['agent-host-unregistered'],
    queryFilter: () => ({ queryKey: ['agent-host-unregistered'] }),
  } as AgentQueryProcedure<Input, Output>;
}

function unregisteredClientQuery<Input, Output>(): AgentClientQuery<Input, Output> {
  return {
    query: async (): Promise<Output> => {
      throw new Error('Agent host is not registered');
    },
  } as AgentClientQuery<Input, Output>;
}

function unregisteredClientMutation<Input, Output>(): AgentClientMutation<Input, Output> {
  return {
    mutate: async (): Promise<Output> => {
      throw new Error('Agent host is not registered');
    },
  };
}

function unregisteredHelper(name: string): never {
  throw new Error(`Agent host is not registered (${name})`);
}

const unregisteredApi: AgentApi = {
  agent: {
    models: unregisteredQuery(),
    conversations: {
      list: unregisteredQuery(),
      trash: unregisteredQuery(),
    },
    messages: {
      list: unregisteredQuery(),
    },
  },
  acp: {
    agents: unregisteredQuery(),
  },
  assistant: {
    status: unregisteredQuery(),
  },
};

const unregisteredClient: AgentClient = {
  agent: {
    conversations: {
      list: unregisteredClientQuery(),
      trash: unregisteredClientQuery(),
      create: unregisteredClientMutation(),
      rename: unregisteredClientMutation(),
      delete: unregisteredClientMutation(),
      restore: unregisteredClientMutation(),
      deleteForever: unregisteredClientMutation(),
      branch: unregisteredClientMutation(),
    },
    messages: {
      append: unregisteredClientMutation(),
      replace: unregisteredClientMutation(),
    },
  },
  acp: {
    start: unregisteredClientMutation(),
    prompt: unregisteredClientMutation(),
    permission: unregisteredClientMutation(),
    stop: unregisteredClientMutation(),
    status: unregisteredClientQuery(),
  },
  assistant: {
    send: unregisteredClientMutation(),
    poll: unregisteredClientQuery(),
  },
  context: {
    prepare: unregisteredClientMutation(),
    send: unregisteredClientMutation(),
    mentions: unregisteredClientQuery(),
    capture: unregisteredClientMutation(),
  },
  files: {
    read: unregisteredClientQuery(),
    write: unregisteredClientMutation(),
  },
  chat: {
    conversations: {
      setArchived: unregisteredClientMutation(),
    },
    messages: {
      list: unregisteredClientQuery(),
    },
  },
  mcp: {
    pendingUiCommands: unregisteredClientQuery(),
    ackUiCommand: unregisteredClientMutation(),
  },
};

/** Local-only context bus: chips live in memory before registration. */
const localContextBusState: AgentContextBusState = {
  chips: [],
  destination: { kind: 'agent' },
  pendingMessage: null,
  setPendingMessage: (message) => {
    localContextBusState.pendingMessage = message;
  },
  addChips: (items) => {
    localContextBusState.chips = [...localContextBusState.chips, ...items];
  },
  removeChip: (id) => {
    localContextBusState.chips = localContextBusState.chips.filter((chip) => chip.id !== id);
  },
  clearChips: () => {
    localContextBusState.chips = [];
  },
  hydrateChips: () => {},
  setDestination: (destination) => {
    localContextBusState.destination = destination;
  },
};

const localContextBus: AgentContextBus = Object.assign(
  <T>(selector: (state: AgentContextBusState) => T): T => selector(localContextBusState),
  { getState: () => localContextBusState },
);

/** Mutable registry behind register/get (one module, so every plugin
 * consumer shares the single registered host). */
export const agentHostState: { host: AgentHost } = {
  host: {
    useSession: () => ({ data: null, isPending: false }),
    useAgentApi: () => unregisteredApi,
    useAgentClient: () => unregisteredClient,
    contextBus: localContextBus,
    captureContext: async () => [],
    openPanel: () => unregisteredHelper('openPanel'),
    openFileInEditor: () => unregisteredHelper('openFileInEditor'),
    isAgentPanelActive: () => false,
    requestConversation: () => unregisteredHelper('requestConversation'),
    useConversationRequest: () => null,
    language: () => 'en',
    translate: (key) => key,
    showUndoToast: () => {},
    hairline: {
      promptComposer: () => null,
      voiceInput: () => null,
      codeBlock: () => null,
      streamingText: () => null,
      toolCall: () => null,
    },
    splitMarkdownBlocks: (text) => (text.trim() ? [text] : []),
  },
};
