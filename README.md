This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Sign-in: one screen, two systems

There is a single sign-in page (`/login`); nobody chooses a role. After the
credentials are accepted, the account's **source** decides which application it
enters (see `src/lib/loginResolver.ts` and `src/lib/experience.ts`):

| Source | Backend | Who | What they get |
|---|---|---|---|
| Organization system | `NEXT_PUBLIC_API_BASE_URL` (central-be, `abhigyangurukul_console`) | Onboarded institutes | The organization's branded application. Administrators work only in **App Management**. |
| Legacy system | `NEXT_PUBLIC_LEGACY_API_BASE_URL` (the original deployment, `abhigyangurukul`) | Existing legacy accounts | The original screens, unchanged. |

The organization system is asked first. The legacy system is asked when the
organization system does not know the account, rejects the password, or knows
it but has attached it to no organization. A refused sign-in shows one message
that never reveals which system knew the email. After sign-in, every request goes
to the source that accepted the credentials. Sign-out clears the session, the
organization context, branding and cached drafts, then returns to `/login`.

### Build configuration

All of these are read at build time.

| Variable | Required | Purpose |
|---|---|---|
| `NEXT_PUBLIC_API_BASE_URL` | yes | The organization system's API, including `/api`. |
| `NEXT_PUBLIC_LEGACY_API_BASE_URL` | no | The legacy system's API, including `/api`. When unset, legacy accounts cannot sign in here. There is deliberately no fallback, so a password is never sent to an address nobody configured. |
| `NEXT_PUBLIC_LEGACY_BRAND_NAME`, `_TAGLINE`, `_LOGO` | no | The legacy screens' identity. Defaults to what they always showed. |
| `NEXT_PUBLIC_PLATFORM_NAME`, `_TAGLINE` | no | The neutral name on public screens when no organization is known. Defaults to "Learning Portal". |

Checks: `npm run verify` (includes `verify:session`, the routing rules) and, in
central-be, `npm run safety:web-login` (a real browser against both systems on
scratch databases).

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
