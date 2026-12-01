# Askwell: product facts

This page is the knowledge source for the chat widget on the Askwell landing page. It describes Askwell itself.

## What Askwell is

Askwell is an AI support chat widget for any website. A business adds its product info (pasted text or uploaded files), copies one script tag into its site, and gets a chat bot that answers visitor questions from that info.

The bot answers only from the info the business adds. If the answer is not in that info, it says it doesn't know instead of guessing.

Askwell works on any website that lets you add a script tag: plain HTML, WordPress, Webflow, Shopify and others.

## How it works, in 3 steps

1. **Add your info.** Sign up, create a project, and add your product info in Knowledge: paste text with a title, or upload a file.
2. **Copy one script tag.** Open Install in your project, copy the script tag, and paste it into your site before `</body>`. A chat button appears in the corner of your site.
3. **Visitors get answers.** Visitors open the chat and ask questions. The bot answers from your info, and you can read every conversation in your dashboard under Conversations.

## Pricing: Free and Pro

Askwell has two plans: Free and Pro.

- **Free** costs $0 per month.
- **Pro** costs $19 per month.

| | Free | Pro |
|---|---|---|
| Price | $0/month | $19/month |
| Projects | 1 | 5 |
| Messages per month (per project) | 100 | 2,000 |
| Knowledge sources (per project, files and pasted text) | 3 | 25 |
| Button color | Default | Any |
| Button position | Bottom right | Any corner |
| Button label | Default | Custom |
| Open animation | Fade | Fade, slide or scale |
| Header text | Default | Custom |
| "Powered by Askwell" badge | Shown | Hidden |

Notes on the plans:

- The message limit counts visitor messages per project and resets every month. When a project reaches its limit, the widget tells visitors it can't answer more questions this month.
- Uploaded files and pasted texts count toward the same knowledge source limit.
- Customizing the widget (color, position, label, animation, header text, hiding the badge) needs Pro. On Free, the widget uses the default look.
- You can start on Free. To upgrade, open Billing in your dashboard and choose Pro. You can manage or cancel your subscription from Billing too. If you cancel, Pro stays active until the end of the period you paid for.

## Install snippet

Each project has its own public key. The install tag looks like this:

```html
<script src="https://<your Askwell address>/widget.js" data-key="pk_..." async></script>
```

You don't need to write it yourself: the Install page in your dashboard gives you the exact tag with your own key and a copy button. Paste it before `</body>` on every page where you want the chat.

The widget adds only a chat button in the corner. It doesn't change your site's styles. The chat opens in a panel next to the button.

## Supported files

You can add knowledge in two ways:

- **Paste text** with a title.
- **Upload a file:** PDF, Markdown (.md) or plain text (.txt). The maximum file size is 10 MB. For PDFs, keep each file under 100 pages; split longer PDFs into parts.

Other file types are not supported. You can delete a source at any time; the bot then stops using it.

## Your dashboard

In the dashboard you can:

- Create projects (1 on Free, up to 5 on Pro).
- Add and delete knowledge sources.
- Copy the install tag.
- Read conversations between visitors and the bot.
- See how many messages each project used this month.
- Customize the widget (Pro).
- Upgrade or manage your plan in Billing.

## Limits and safety

- A visitor message can be up to 1,000 characters.
- To stop abuse, each site's widget accepts a limited number of messages per minute from the same visitor. If they send too many, the widget asks them to wait a moment.

## What Askwell does not do

These are not part of Askwell:

- Word documents (DOCX) and spreadsheet uploads.
- Reading or scraping your website to learn from it. Add your info as text or files instead.
- Scoring visitors by buying intent.
- A live, auto-refreshing conversation view. Refresh the Conversations page to see new chats.
- A human taking over a chat from the bot.
- Choosing between different AI models or providers.
- Teams: an account has one member. You can't invite teammates.

## Getting started

Click "Start free" on the landing page to sign up. Then create a project, add your info, and paste the script tag into your site.
