/** Image server procedure input/output types (issue #319):
 * projected from the server image router declaration so the
 * plugin host contract cannot drift from the procedures the
 * client registers; registration assignability is the gate. */
import type { ImageDocument } from '@dockflow/lib/components/image/image-host/image-server-types';

export interface ImageProcedureTypesPart07 {
  acquireEditLock: {
    kind: 'mutation';
    input: {
      id: string;
    };
    output: {
      acquired: boolean;
      lock: import('@dockflow/lib/image/image-collaboration/part-01').EditLock | null;
    };
  };
  addComment: {
    kind: 'mutation';
    input: {
      id: string;
      x: number;
      y: number;
      layerId?: string | null | undefined;
      body: string;
    };
    output: {
      comment?: import('@dockflow/lib/image/image-collaboration/part-01').ImageComment | undefined;
      summary: {
        total: number;
        unresolved: number;
        resolved: number;
        replies: number;
        mentions: string[];
      };
    };
  };
  collaborationState: {
    kind: 'query';
    input: {
      id: string;
    };
    output: {
      state: {
        documentId: string;
        ownerId: string;
        ownerEmail: string | null;
        createdAt: string;
        updatedAt: string;
        invites: import('@dockflow/lib/image/image-collaboration/part-01').ImageInvite[];
        comments: import('@dockflow/lib/image/image-collaboration/part-01').ImageComment[];
        presence: import('@dockflow/lib/image/image-collaboration/part-01').PresenceEntry[];
        lock: import('@dockflow/lib/image/image-collaboration/part-01').EditLock | null;
        versions: import('@dockflow/lib/image/image-collaboration/part-01').VersionEntry[];
        libraries: import('@dockflow/lib/image/image-collaboration/part-01').SharedLibrary[];
        licenses: import('@dockflow/lib/image/image-collaboration/part-01').StockLicense[];
        activatedFonts: string[];
        sync: {
          lastSyncedAt: string | null;
          offline: boolean;
          queuedOps: import('@dockflow/lib/image/image-collaboration/part-01').OfflineOp[];
        };
        links: {
          id: string;
          label: string;
          role: 'viewer' | 'commenter';
          allowGuestComment: boolean;
          createdAt: string;
          expiresAt: string | null;
          revokedAt: string | null;
          redeemCount: number;
        }[];
      };
      role: import('@dockflow/lib/image/image-collaboration/part-01').CollabRole;
      permissions: import('@dockflow/lib/image/image-collaboration/part-01').RolePermissions;
      comments: {
        total: number;
        unresolved: number;
        resolved: number;
        replies: number;
        mentions: string[];
      };
      mentions: {
        notifications: import('@dockflow/lib/image/image-collaboration/part-01').MentionNotification[];
        unread: number;
      };
      presence: import('@dockflow/lib/image/image-collaboration/part-01').PresenceEntry[];
      lock: import('@dockflow/lib/image/image-collaboration/part-01').EditLock | null;
      sync: {
        status: import('@dockflow/lib/image/image-collaboration/part-02').SyncStatus;
        message: string;
      };
    };
  };
  createShareLink: {
    kind: 'mutation';
    input: {
      id: string;
      role: 'commenter' | 'viewer';
      label?: string | undefined;
      allowGuestComment?: boolean | undefined;
      expiresDays?: number | undefined;
    };
    output: {
      token: string;
      link:
        | {
            id: string;
            label: string;
            role: 'viewer' | 'commenter';
            allowGuestComment: boolean;
            createdAt: string;
            expiresAt: string | null;
            revokedAt: string | null;
            redeemCount: number;
          }
        | undefined;
    };
  };
  deleteCloudVersion: {
    kind: 'mutation';
    input: {
      id: string;
      versionId: string;
    };
    output: {
      versions: import('@dockflow/lib/image/image-collaboration/part-01').VersionEntry[];
    };
  };
  deleteComment: {
    kind: 'mutation';
    input: {
      id: string;
      commentId: string;
    };
    output: {
      summary: {
        total: number;
        unresolved: number;
        resolved: number;
        replies: number;
        mentions: string[];
      };
    };
  };
  exportShortcutSet: {
    kind: 'mutation';
    input: void;
    output: {
      name: string;
      kys: string;
      summary: string;
      conflicts: {
        key: string;
        commands: string[];
      }[];
    };
  };
  flushOfflineQueue: {
    kind: 'mutation';
    input: {
      id: string;
    };
    output: {
      flushed: import('@dockflow/lib/image/image-collaboration/part-01').OfflineOp[];
      lastSyncedAt: string | null;
      queuedOps: import('@dockflow/lib/image/image-collaboration/part-01').OfflineOp[];
    };
  };
  homeScreen: {
    kind: 'query';
    input: {
      query?: string | undefined;
    };
    output: {
      recent: import('@dockflow/lib/image/image-workspace/part-02').RecentDocument[];
      tutorials: readonly [
        {
          readonly id: 'get-started';
          readonly title: 'Get started with the Image panel';
          readonly minutes: 5;
        },
        {
          readonly id: 'layers-masks';
          readonly title: 'Layers, masks and clipping';
          readonly minutes: 8;
        },
        {
          readonly id: 'camera-raw';
          readonly title: 'Develop with Camera Raw';
          readonly minutes: 10;
        },
        {
          readonly id: 'generative';
          readonly title: 'Generative fill and sky replacement';
          readonly minutes: 6;
        },
        {
          readonly id: 'actions';
          readonly title: 'Automate with actions and scripts';
          readonly minutes: 7;
        },
      ];
      workspaces: {
        id: string;
        name: string;
      }[];
    };
  };
  inviteToEdit: {
    kind: 'mutation';
    input: {
      id: string;
      email: string;
      role: 'commenter' | 'editor' | 'viewer';
      expiresDays?: number | undefined;
    };
    output: {
      documentId: string;
      ownerId: string;
      ownerEmail: string | null;
      createdAt: string;
      updatedAt: string;
      invites: import('@dockflow/lib/image/image-collaboration/part-01').ImageInvite[];
      comments: import('@dockflow/lib/image/image-collaboration/part-01').ImageComment[];
      presence: import('@dockflow/lib/image/image-collaboration/part-01').PresenceEntry[];
      lock: import('@dockflow/lib/image/image-collaboration/part-01').EditLock | null;
      versions: import('@dockflow/lib/image/image-collaboration/part-01').VersionEntry[];
      libraries: import('@dockflow/lib/image/image-collaboration/part-01').SharedLibrary[];
      licenses: import('@dockflow/lib/image/image-collaboration/part-01').StockLicense[];
      activatedFonts: string[];
      sync: {
        lastSyncedAt: string | null;
        offline: boolean;
        queuedOps: import('@dockflow/lib/image/image-collaboration/part-01').OfflineOp[];
      };
      links: {
        id: string;
        label: string;
        role: 'viewer' | 'commenter';
        allowGuestComment: boolean;
        createdAt: string;
        expiresAt: string | null;
        revokedAt: string | null;
        redeemCount: number;
      }[];
    };
  };
  markMentionsRead: {
    kind: 'mutation';
    input: {
      id: string;
      notificationIds?: string[] | undefined;
    };
    output: {
      marked: number;
      mentions: {
        notifications: import('@dockflow/lib/image/image-collaboration/part-01').MentionNotification[];
        unread: number;
      };
    };
  };
  performanceReadout: {
    kind: 'query';
    input: {
      id?: string | undefined;
    };
    output: {
      memoryBudgetBytes: number;
      documentBytes: number;
      historyBytes: number;
      scratchBytes: number;
      cachePyramid: {
        level: number;
        width: number;
        height: number;
        bytes: number;
      }[];
      efficiencyPercent: number;
      gpuStatus: string;
      totalMemoryBytes: number;
      freeMemoryBytes: number;
      scratchDisk: string;
      scratchDiskBytes: number;
      cacheTileSizeKb: number;
    };
  };
  presenceHeartbeat: {
    kind: 'mutation';
    input: {
      id: string;
      cursor?:
        | {
            x: number;
            y: number;
          }
        | null
        | undefined;
      selectionLabel?: string | null | undefined;
      selection?:
        | import('@dockflow/lib/image/image-collaboration/part-01').PresenceRect
        | null
        | undefined;
      layerId?: string | null | undefined;
    };
    output: {
      presence: import('@dockflow/lib/image/image-collaboration/part-01').PresenceEntry[];
      lock: import('@dockflow/lib/image/image-collaboration/part-01').EditLock | null;
    };
  };
  queueOfflineOperation: {
    kind: 'mutation';
    input: {
      id: string;
      kind: string;
      label: string;
      target?: string | null | undefined;
    };
    output: {
      queuedOps: import('@dockflow/lib/image/image-collaboration/part-01').OfflineOp[];
      offline: boolean;
    };
  };
  redeemShareLink: {
    kind: 'mutation';
    input: {
      id: string;
      token: string;
      displayName?: string | undefined;
    };
    output: {
      role: string;
      documentId: string;
    };
  };
  releaseEditLock: {
    kind: 'mutation';
    input: {
      id: string;
      force?: boolean | undefined;
    };
    output: {
      lock: import('@dockflow/lib/image/image-collaboration/part-01').EditLock | null;
    };
  };
  replyComment: {
    kind: 'mutation';
    input: {
      id: string;
      commentId: string;
      body: string;
    };
    output: {
      summary: {
        total: number;
        unresolved: number;
        resolved: number;
        replies: number;
        mentions: string[];
      };
    };
  };
  resetPreferences: {
    kind: 'mutation';
    input: {
      category?: string | undefined;
    };
    output: {
      preferences: import('@dockflow/lib/image/image-workspace/part-01').ImagePreferences;
      diffs: {
        category: string;
        key: string;
        value: import('@dockflow/lib/image/image-workspace/part-01').PrefValue;
      }[];
    };
  };
  resolveComment: {
    kind: 'mutation';
    input: {
      id: string;
      commentId: string;
      resolved: boolean;
    };
    output: {
      summary: {
        total: number;
        unresolved: number;
        resolved: number;
        replies: number;
        mentions: string[];
      };
    };
  };
  respondToInvite: {
    kind: 'mutation';
    input: {
      id: string;
      accept: boolean;
    };
    output: {
      state: {
        documentId: string;
        ownerId: string;
        ownerEmail: string | null;
        createdAt: string;
        updatedAt: string;
        invites: import('@dockflow/lib/image/image-collaboration/part-01').ImageInvite[];
        comments: import('@dockflow/lib/image/image-collaboration/part-01').ImageComment[];
        presence: import('@dockflow/lib/image/image-collaboration/part-01').PresenceEntry[];
        lock: import('@dockflow/lib/image/image-collaboration/part-01').EditLock | null;
        versions: import('@dockflow/lib/image/image-collaboration/part-01').VersionEntry[];
        libraries: import('@dockflow/lib/image/image-collaboration/part-01').SharedLibrary[];
        licenses: import('@dockflow/lib/image/image-collaboration/part-01').StockLicense[];
        activatedFonts: string[];
        sync: {
          lastSyncedAt: string | null;
          offline: boolean;
          queuedOps: import('@dockflow/lib/image/image-collaboration/part-01').OfflineOp[];
        };
        links: {
          id: string;
          label: string;
          role: 'viewer' | 'commenter';
          allowGuestComment: boolean;
          createdAt: string;
          expiresAt: string | null;
          revokedAt: string | null;
          redeemCount: number;
        }[];
      };
      role: import('@dockflow/lib/image/image-collaboration/part-01').CollabRole | null;
    };
  };
  restoreCloudVersion: {
    kind: 'mutation';
    input: {
      id: string;
      versionId: string;
    };
    output: {
      doc: ImageDocument;
      versionId: string;
    };
  };
  revokeInvite: {
    kind: 'mutation';
    input: {
      id: string;
      inviteId: string;
    };
    output: {
      documentId: string;
      ownerId: string;
      ownerEmail: string | null;
      createdAt: string;
      updatedAt: string;
      invites: import('@dockflow/lib/image/image-collaboration/part-01').ImageInvite[];
      comments: import('@dockflow/lib/image/image-collaboration/part-01').ImageComment[];
      presence: import('@dockflow/lib/image/image-collaboration/part-01').PresenceEntry[];
      lock: import('@dockflow/lib/image/image-collaboration/part-01').EditLock | null;
      versions: import('@dockflow/lib/image/image-collaboration/part-01').VersionEntry[];
      libraries: import('@dockflow/lib/image/image-collaboration/part-01').SharedLibrary[];
      licenses: import('@dockflow/lib/image/image-collaboration/part-01').StockLicense[];
      activatedFonts: string[];
      sync: {
        lastSyncedAt: string | null;
        offline: boolean;
        queuedOps: import('@dockflow/lib/image/image-collaboration/part-01').OfflineOp[];
      };
      links: {
        id: string;
        label: string;
        role: 'viewer' | 'commenter';
        allowGuestComment: boolean;
        createdAt: string;
        expiresAt: string | null;
        revokedAt: string | null;
        redeemCount: number;
      }[];
    };
  };
  revokeShareLink: {
    kind: 'mutation';
    input: {
      id: string;
      linkId: string;
    };
    output: {
      documentId: string;
      ownerId: string;
      ownerEmail: string | null;
      createdAt: string;
      updatedAt: string;
      invites: import('@dockflow/lib/image/image-collaboration/part-01').ImageInvite[];
      comments: import('@dockflow/lib/image/image-collaboration/part-01').ImageComment[];
      presence: import('@dockflow/lib/image/image-collaboration/part-01').PresenceEntry[];
      lock: import('@dockflow/lib/image/image-collaboration/part-01').EditLock | null;
      versions: import('@dockflow/lib/image/image-collaboration/part-01').VersionEntry[];
      libraries: import('@dockflow/lib/image/image-collaboration/part-01').SharedLibrary[];
      licenses: import('@dockflow/lib/image/image-collaboration/part-01').StockLicense[];
      activatedFonts: string[];
      sync: {
        lastSyncedAt: string | null;
        offline: boolean;
        queuedOps: import('@dockflow/lib/image/image-collaboration/part-01').OfflineOp[];
      };
      links: {
        id: string;
        label: string;
        role: 'viewer' | 'commenter';
        allowGuestComment: boolean;
        createdAt: string;
        expiresAt: string | null;
        revokedAt: string | null;
        redeemCount: number;
      }[];
    };
  };
  saveCloudVersion: {
    kind: 'mutation';
    input: {
      id: string;
      label?: string | undefined;
      note?: string | undefined;
    };
    output: {
      version: {
        id: `${string}-${string}-${string}-${string}-${string}`;
        label: string;
        note: string;
        authorId: string;
        authorName: string;
        createdAt: string;
        checksum: string;
        sizeBytes: number;
        layerCount: number;
        width: number;
        height: number;
      };
      versions: import('@dockflow/lib/image/image-collaboration/part-01').VersionEntry[];
    };
  };
  savePreferences: {
    kind: 'mutation';
    input: {
      preferences: unknown;
    };
    output: {
      preferences: import('@dockflow/lib/image/image-workspace/part-01').ImagePreferences;
      diffs: {
        category: string;
        key: string;
        value: import('@dockflow/lib/image/image-workspace/part-01').PrefValue;
      }[];
    };
  };
  setOfflineMode: {
    kind: 'mutation';
    input: {
      id: string;
      offline: boolean;
    };
    output: {
      offline: boolean;
      queuedOps: import('@dockflow/lib/image/image-collaboration/part-01').OfflineOp[];
    };
  };
  sharedWithMe: {
    kind: 'query';
    input:
      | {
          cursor?: string | undefined;
          limit?: number | undefined;
        }
      | undefined;
    output: {
      items: {
        documentId: string;
        name: string;
        ownerId: string;
        ownerEmail: string | null;
        role: 'commenter' | 'editor' | 'owner' | 'viewer';
        status: import('@dockflow/lib/image/image-collaboration/part-01').InviteStatus;
        updatedAt: string;
        unresolvedComments: number;
      }[];
      nextCursor: string | null;
    };
  };
}
