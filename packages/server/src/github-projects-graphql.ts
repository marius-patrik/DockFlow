export const PROJECT_FIELD_FRAGMENT = `
  fragment ProjectFieldParts on ProjectV2FieldConfiguration {
    ... on ProjectV2FieldCommon { id name dataType }
    ... on ProjectV2SingleSelectField {
      options { id name color description }
    }
    ... on ProjectV2IterationField {
      configuration {
        duration
        startDate
        iterations { id title startDate duration }
      }
    }
  }`;

export const PROJECT_SUMMARY_FRAGMENT = `
  fragment ProjectSummaryParts on ProjectV2 {
    id number title shortDescription closed public template url updatedAt
    owner {
      __typename
      ... on User { login }
      ... on Organization { login }
    }
    items { totalCount }
  }`;

export interface RawField {
  id?: string | undefined;
  name?: string | undefined;
  dataType?: string;
  options?:
    | Array<{ id: string; name: string; color: string; description: string | null }>
    | undefined;
  configuration?: {
    duration: number;
    startDate: string;
    iterations: Array<{ id: string; title: string; startDate: string; duration: number }>;
  };
}

export interface RawSummary {
  id: string;
  number: number;
  title: string;
  shortDescription: string | null;
  closed: boolean;
  public: boolean;
  template: boolean;
  url: string;
  updatedAt: string;
  owner: { __typename: string; login?: string };
  items: { totalCount: number };
}

export interface RawFieldValue {
  __typename: string;
  field?: RawField;
  text?: string | null | undefined;
  number?: number | null | undefined;
  date?: string | null | undefined;
  name?: string | undefined;
  optionId?: string;
  title?: string;
  iterationId?: string;
  labels?: { nodes: Array<{ name: string; color: string } | null> } | undefined;
  users?: { nodes: Array<{ login: string; avatarUrl: string } | null> };
  milestone?: { title: string } | null | undefined;
  repository?: { nameWithOwner: string } | null;
  pullRequests?: { nodes: Array<{ number: number; title: string } | null> };
}

export interface RawContent {
  __typename: string;
  id?: string | undefined;
  title?: string;
  body?: string | null | undefined;
  number?: number | undefined;
  state?: string | undefined;
  url?: string;
  repository?: { nameWithOwner: string };
  assignees?: { nodes: Array<{ login: string; avatarUrl: string } | null> } | undefined;
  labels?: { nodes: Array<{ name: string; color: string } | null> } | undefined;
}

export interface RawItem {
  id: string;
  type: string;
  isArchived: boolean;
  content: RawContent | null;
  fieldValues: { nodes: Array<RawFieldValue | null> };
}
