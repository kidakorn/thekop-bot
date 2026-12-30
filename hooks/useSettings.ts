import useSWR from 'swr'
import { useState } from 'react'

const fetcher = (url: string) => fetch(url).then(r => {
  if (!r.ok) throw Error('Settings unavailable')
  return r.json()
})

export interface SettingsData {
  pageId?: string
  pageAccessToken?: string
  news_schedule: string[]
  rss_feeds?: { name: string; url: string; isActive?: boolean }[]
  disable_ai?: boolean
  postAsPhoto?: boolean
  addTextOnImage?: boolean
}

export function useSettings() {
  const { data: settingsData, error: settingsError, mutate: mutateSettings, isLoading: settingsLoading } =
    useSWR<SettingsData>('/api/settings', fetcher)

  const [editedPageId, setEditedPageId] = useState(settingsData?.pageId || '')
  const [editedPageAccessToken, setEditedPageAccessToken] = useState(settingsData?.pageAccessToken || '')
  const [editedNews, setEditedNews] = useState(settingsData?.news_schedule || [])
  const [editedDisableAi, setEditedDisableAi] = useState(settingsData?.disable_ai ?? false)
  const [editedPostAsPhoto, setEditedPostAsPhoto] = useState(settingsData?.postAsPhoto ?? true)
  const [editedAddTextOnImage, setEditedAddTextOnImage] = useState(settingsData?.addTextOnImage ?? false)
  
  const [newNewsTime, setNewNewsTime] = useState('12:00')
  const [savingSettings, setSavingSettings] = useState(false)

  const activeSchedules = (() => {
    const news = settingsData?.news_schedule ?? ['08:00', '11:00', '12:00', '14:00', '16:00', '18:00', '20:00', '22:00']
    const items: { time: string; label: string; isReel: boolean; cron: string }[] = []

    news.forEach(time => {
      const [h, m] = time.split(':')
      items.push({
        time,
        label: `${parseInt(h) < 12 ? 'Morning' : parseInt(h) < 17 ? 'Afternoon' : 'Evening'} News`,
        isReel: false,
        cron: `${parseInt(m)} ${parseInt(h)} * * * (Asia/Bangkok)`
      })
    })

    return items.sort((a, b) => a.time.localeCompare(b.time))
  })()

  return {
    settingsData, settingsError,
    mutateSettings,
    settingsLoading,
    editedPageId, setEditedPageId,
    editedPageAccessToken, setEditedPageAccessToken,
    editedNews, setEditedNews,
    editedDisableAi, setEditedDisableAi,
    editedPostAsPhoto, setEditedPostAsPhoto,
    editedAddTextOnImage, setEditedAddTextOnImage,
    newNewsTime, setNewNewsTime,
    savingSettings, setSavingSettings,
    activeSchedules
  }
}
