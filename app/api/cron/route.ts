import { NextResponse } from 'next/server'

// Vercel Schedules hits this endpoint every 30 min (see vercel.json).
// It verifies CRON_SECRET, then triggers the bot via GitHub repository_dispatch
// (reliable) instead of GitHub's own schedule (unreliable). The bot itself
// checks the DB schedule before posting, so posting still follows the set times.

export async function GET(request: Request) {
  return handleCron(request)
}

export async function POST(request: Request) {
  return handleCron(request)
}

async function handleCron(request: Request) {
  try {
    // Vercel sends Authorization: Bearer <CRON_SECRET> when CRON_SECRET is set
    const cronSecret = process.env.CRON_SECRET
    const authHeader = request.headers.get('authorization') || ''
    if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const pat = process.env.GITHUB_PAT
    if (!pat) {
      return NextResponse.json({ error: 'GITHUB_PAT is not set' }, { status: 500 })
    }

    // Trigger GitHub Action via repository_dispatch (event: scheduled-news)
    const res = await fetch('https://api.github.com/repos/kidakorn/thekop-bot/dispatches', {
      method: 'POST',
      headers: {
        'Accept': 'application/vnd.github.v3+json',
        'Authorization': `token ${pat}`,
      },
      body: JSON.stringify({ event_type: 'scheduled-news' }),
    })

    if (res.ok || res.status === 204) {
      return NextResponse.json({ success: true, mode: 'github' })
    }

    const errText = await res.text()
    console.error('GitHub API Error:', errText)
    return NextResponse.json({ error: `GitHub API: ${errText}` }, { status: res.status })
  } catch (err) {
    console.error('Cron Error:', err)
    return NextResponse.json({ error: 'Failed to trigger bot' }, { status: 500 })
  }
}
