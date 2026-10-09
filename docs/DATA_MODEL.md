# SpinDestiny — Data Model

> Status: Phase 0 stub. Full schema defined in Phase 2 (`prisma/schema.prisma`).

## Planned models

| Model               | Purpose                                                                    |
| ------------------- | -------------------------------------------------------------------------- |
| `Character`         | Persisted character with all attributes, score, rarity, and config version |
| `GenerationSession` | Tracks a spin session; enforces idempotency via unique token               |
| `SpinEvent`         | Ordered event log per session (future reel rendering interface)            |
| `AdminUser`         | Admin accounts with bcrypt-hashed passwords                                |
| `ConsentRecord`     | Tracks user cookie/privacy consent choices                                 |
| `ModerationReport`  | User-submitted abuse reports on character names                            |
| `AuditEvent`        | Immutable log of admin actions                                             |

## Key constraints

- `GenerationSession.token` — unique, prevents duplicate character creation
- `Character.sessionId` — one character per session
- `SpinEvent.(sessionId, sequence)` — unique composite, enforces ordering
- `AuditEvent` — insert-only, no deletes

## Indexes (planned)

- `Character.(score DESC, createdAt ASC)` — leaderboard queries
- `Character.alignment` — hero/villain leaderboard filter
- `Character.isPublished` — exclude moderated content
- `GenerationSession.token` — idempotency lookups
