'use client'

import {
  JobApplication,
  ThesisInfo,
  ModelExperiment,
  ResearchProject,
  MilestoneItem,
  LeetCodeItem,
  KnowledgeFlashcard,
  DailyTop3Item,
  PlanTask,
  HabitItem,
  QuickCaptureNote,
  EnergyMoodLog,
  TimeBlockItem,
} from '@/types'
import {
  INITIAL_JOBS,
  INITIAL_THESIS,
  INITIAL_MODELS,
  INITIAL_PROJECTS,
  INITIAL_MILESTONES,
  INITIAL_LEETCODE,
  INITIAL_FLASHCARDS,
  INITIAL_HABITS,
  INITIAL_NOTES,
  INITIAL_TIMEBLOCKS,
} from './sample-data'
import { getSupabase, isSupabaseConfigured } from './supabase'
import { normalizeJobStatus } from './feishu-parser'
import { getLocalDateKey } from './utils'
import { LEGACY_MODELS, LEGACY_PROJECTS } from './legacy-research-plan'
import { THESIS_TITLE, THESIS_CHAPTER_TITLES, THESIS_CHAPTER_NOTES, THESIS_OUTLINE } from './thesis-outline'
import { normalizeDashboardVisibility, type DashboardVisibility } from './dashboard'
import { parseResearchProgress, type ResearchProgress } from './research-progress'

const LEGACY_CHAPTER_NOTES = [
  '明确“少人化、机械化、智能化”需求，综述隧道开挖支护机理与智能决策系统。',
  '研究主洞/平导不同围岩与工法下的机械装备空间适配性与高效谱系化配置。',
  '揭示围岩应力状态、压力拱演化规律以及岩-支-机相互作用机理。',
  '构建“围岩性态-支护参数-结构安全”数据集，开发物理约束神经网络模型。',
  '集成工法选择、支护设计与装备配置算法，选取典型工程算例测试验证。',
  '总结全工序机械化智能配置核心成果与创新点。',
]

export const STORAGE_KEYS = {
  JOBS: 'workspace_jobs_v4',
  THESIS: 'workspace_thesis_v4',
  MODELS: 'workspace_models_v4',
  PROJECTS: 'workspace_projects_v4',
  MILESTONES: 'workspace_milestones_v4',
  RESEARCH_PROGRESS: 'workspace_research_progress_v1',
  LEETCODE: 'workspace_leetcode_v4',
  FLASHCARDS: 'workspace_flashcards_v4',
  TOP3: 'workspace_top3_v4',
  PLAN_TASKS: 'workspace_plan_tasks_v1',
  DASHBOARD_VISIBILITY: 'workspace_dashboard_visibility_v1',
  HABITS: 'workspace_habits_v4',
  NOTES: 'workspace_notes_v4',
  ENERGY_MOOD_LOGS: 'workspace_energy_mood_logs_v4',
  TIMEBLOCKS: 'workspace_timeblocks_v4',
  CAREER_DEADLINE: 'workspace_career_deadline_v4',
  CAREER_COUNTDOWN: 'workspace_career_countdown_v1',
  THESIS_DRAFT_DEADLINE: 'workspace_thesis_draft_deadline_v4',
  THESIS_COUNTDOWN: 'workspace_thesis_countdown_v1',
}

export const DEFAULT_CAREER_COUNTDOWN = { title: '秋招冲刺截止', date: '2026-11-20' }

export const DEFAULT_THESIS_COUNTDOWN = { title: '初稿完成送审', date: '2027-02-04' }

type Countdown = { title: string; date: string }

function isCountdown(value: unknown): value is Countdown {
  if (!value || typeof value !== 'object') return false
  const { title, date } = value as Record<string, unknown>
  return typeof title === 'string' && !!title.trim() && typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)
}

export type CloudSyncStatus = 'unconfigured' | 'syncing' | 'synced' | 'error'

let currentSyncStatus: CloudSyncStatus = isSupabaseConfigured() ? 'syncing' : 'unconfigured'
let lastSyncTime: string | null = null

function dispatchStatusChange() {
  if (typeof window === 'undefined') return
  window.dispatchEvent(
    new CustomEvent('workspace-sync-status', {
      detail: { status: currentSyncStatus, lastSyncTime },
    })
  )
}

function getItem<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback
  try {
    const item = localStorage.getItem(key)
    if (item) return JSON.parse(item)

    // 平滑兼容迁移：若 v4 为空且是 jobs/notes，检查是否有 v3 数据
    if (key.endsWith('_v4')) {
      const oldKey = key.replace('_v4', '_v3')
      const oldItem = localStorage.getItem(oldKey)
      if (oldItem && (key === STORAGE_KEYS.JOBS || key === STORAGE_KEYS.NOTES)) {
        return JSON.parse(oldItem)
      }
    }

    return fallback
  } catch (e) {
    console.error(`Error reading ${key} from localStorage`, e)
    return fallback
  }
}

function setItem<T>(key: string, value: T, syncCloud = true): void {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(key, JSON.stringify(value))
    // 派发自定义事件以支持跨组件即时响应
    window.dispatchEvent(new CustomEvent('workspace-data-updated', { detail: { key } }))

    // 异步同步至 Supabase 云端数据库
    if (syncCloud && isSupabaseConfigured()) {
      syncKeyToCloud(key, value)
    }
  } catch (e) {
    console.error(`Error writing ${key} to localStorage`, e)
  }
}

async function syncKeyToCloud(key: string, value: any) {
  const supabase = getSupabase()
  if (!supabase) return

  try {
    currentSyncStatus = 'syncing'
    dispatchStatusChange()

    const { error } = await supabase.from('workspace_storage').upsert({
      key,
      value,
      updated_at: new Date().toISOString(),
    })

    if (error) {
      console.warn(`Supabase sync failed for ${key}:`, error.message)
      currentSyncStatus = 'error'
    } else {
      currentSyncStatus = 'synced'
      lastSyncTime = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    }
    dispatchStatusChange()
  } catch (err) {
    console.warn(`Supabase error for ${key}:`, err)
    currentSyncStatus = 'error'
    dispatchStatusChange()
  }
}


// 仅升级完整匹配的旧版默认记录，保留编辑记录与显式清空。
export function upgradeResearchDefaults<T extends { id: string }>(items: T[], legacy: T[], defaults: T[]): T[] {
  const canonical = (value: unknown): string => {
    if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']'
    if (value !== null && typeof value === 'object') {
      const object = value as Record<string, unknown>
      return '{' + Object.keys(object).sort().map((key) => JSON.stringify(key) + ':' + canonical(object[key])).join(',') + '}'
    }
    return JSON.stringify(value) ?? 'undefined'
  }
  return items.flatMap((item) => {
    const isLegacyDefault = legacy.some((old) => old.id === item.id && canonical(item) === canonical(old))
    if (!isLegacyDefault) return [item]
    return defaults.filter((next) => !items.some((existing) => existing.id === next.id && existing.id !== item.id))
  })
}

export const StorageService = {
  // 退出当前设备时清除个人数据缓存；云端数据保留供下次登录恢复
  clearLocalCache: () => {
    if (typeof window === 'undefined') return
    Object.values(STORAGE_KEYS).forEach((key) => localStorage.removeItem(key))
    Object.keys(sessionStorage).filter((key) => key.startsWith('knowledge-draft:')).forEach((key) => sessionStorage.removeItem(key))
  },

  // 云端同步状态
  getSyncStatus: (): { status: CloudSyncStatus; isConfigured: boolean; lastSyncTime: string | null } => {
    return {
      status: currentSyncStatus,
      isConfigured: isSupabaseConfigured(),
      lastSyncTime,
    }
  },

  // 初始化从云端拉取全量数据
  initCloudSync: async () => {
    if (typeof window === 'undefined') return
    if (!isSupabaseConfigured()) {
      currentSyncStatus = 'unconfigured'
      dispatchStatusChange()
      return
    }

    const supabase = getSupabase()
    if (!supabase) return

    try {
      currentSyncStatus = 'syncing'
      dispatchStatusChange()

      const { data, error } = await supabase.from('workspace_storage').select('key, value')

      if (error) {
        console.warn('Failed to fetch from Supabase:', error.message)
        currentSyncStatus = 'error'
        dispatchStatusChange()
        return
      }

      if (data && data.length > 0) {
        // 云端有数据，同步写入本地 LocalStorage
        data.forEach((row) => {
          if (row.key && row.value !== undefined) {
            localStorage.setItem(row.key, JSON.stringify(row.value))
          }
        })
        currentSyncStatus = 'synced'
        lastSyncTime = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
        dispatchStatusChange()
        window.dispatchEvent(new CustomEvent('workspace-data-updated', { detail: { source: 'cloud-pull' } }))
      } else {
        // 云端表为空（初次部署），自动将本地全量数据推送到云端
        await StorageService.pushAllToCloud()
      }
    } catch (err) {
      console.warn('initCloudSync error:', err)
      currentSyncStatus = 'error'
      dispatchStatusChange()
    }
  },

  // 手动/首次将本地全量数据推送到 Supabase 云端
  pushAllToCloud: async () => {
    const supabase = getSupabase()
    if (!supabase) return false

    try {
      currentSyncStatus = 'syncing'
      dispatchStatusChange()

      const thesisCountdown = getItem<unknown>(STORAGE_KEYS.THESIS_COUNTDOWN, null)
      const payload = [
        { key: STORAGE_KEYS.JOBS, value: StorageService.getJobs() },
        { key: STORAGE_KEYS.THESIS, value: StorageService.getThesis() },
        { key: STORAGE_KEYS.MODELS, value: StorageService.getModels() },
        { key: STORAGE_KEYS.PROJECTS, value: StorageService.getProjects() },
        { key: STORAGE_KEYS.MILESTONES, value: StorageService.getMilestones() },
        { key: STORAGE_KEYS.RESEARCH_PROGRESS, value: StorageService.getResearchProgress() },
        { key: STORAGE_KEYS.LEETCODE, value: StorageService.getLeetCode() },
        { key: STORAGE_KEYS.FLASHCARDS, value: StorageService.getFlashcards() },
        { key: STORAGE_KEYS.TOP3, value: StorageService.getTop3() },
        { key: STORAGE_KEYS.PLAN_TASKS, value: StorageService.getPlanTasks() },
        { key: STORAGE_KEYS.DASHBOARD_VISIBILITY, value: StorageService.getDashboardVisibility() },
        { key: STORAGE_KEYS.HABITS, value: StorageService.getHabits() },
        { key: STORAGE_KEYS.NOTES, value: StorageService.getNotes() },
        { key: STORAGE_KEYS.ENERGY_MOOD_LOGS, value: StorageService.getEnergyMoodLogs() },
        { key: STORAGE_KEYS.TIMEBLOCKS, value: StorageService.getTimeBlocks() },
        { key: STORAGE_KEYS.CAREER_COUNTDOWN, value: StorageService.getCareerCountdown() },
      ]

      if (isCountdown(thesisCountdown)) {
        payload.push({ key: STORAGE_KEYS.THESIS_COUNTDOWN, value: thesisCountdown })
      }

      const { error } = await supabase.from('workspace_storage').upsert(
        payload.map((item) => ({ ...item, updated_at: new Date().toISOString() }))
      )

      if (error) {
        console.warn('pushAllToCloud error:', error.message)
        currentSyncStatus = 'error'
        dispatchStatusChange()
        return false
      }

      currentSyncStatus = 'synced'
      lastSyncTime = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      dispatchStatusChange()
      return true
    } catch (err) {
      console.warn('pushAllToCloud exception:', err)
      currentSyncStatus = 'error'
      dispatchStatusChange()
      return false
    }
  },

  // 求职数据 (严格规范化状态并尊重用户显式编辑)
  getJobs: (): JobApplication[] => {
    const list = getItem<JobApplication[]>(STORAGE_KEYS.JOBS, INITIAL_JOBS)
    return list.map((job) => {
      return {
        ...job,
        status: normalizeJobStatus(job.status),
      }
    })
  },
  saveJobs: (jobs: JobApplication[]) => setItem(STORAGE_KEYS.JOBS, jobs),
  addJob: (job: JobApplication) => {
    const list = StorageService.getJobs()
    StorageService.saveJobs([job, ...list])
  },
  updateJob: (job: JobApplication) => {
    const list = StorageService.getJobs()
    StorageService.saveJobs(list.map((j) => (j.id === job.id ? job : j)))
  },
  deleteJob: (id: string) => {
    const list = StorageService.getJobs()
    StorageService.saveJobs(list.filter((j) => j.id !== id))
  },
  batchDeleteJobs: (ids: string[]) => {
    const idSet = new Set(ids)
    const list = StorageService.getJobs()
    StorageService.saveJobs(list.filter((j) => !idSet.has(j.id)))
  },
  batchAddJobs: (newJobs: JobApplication[]) => {
    const existing = StorageService.getJobs()
    const existingIds = new Set(existing.map((j) => `${j.company.toLowerCase()}_${j.role.toLowerCase()}`))

    // 去重匹配
    const toAdd = newJobs.filter((j) => !existingIds.has(`${j.company.toLowerCase()}_${j.role.toLowerCase()}`))
    StorageService.saveJobs([...toAdd, ...existing])
    return { added: toAdd.length, skipped: newJobs.length - toAdd.length }
  },

  // 倒计时重要里程碑日期
  getCareerCountdown: () => {
    const saved = getItem<unknown>(STORAGE_KEYS.CAREER_COUNTDOWN, null)
    if (isCountdown(saved)) return saved
    return {
      ...DEFAULT_CAREER_COUNTDOWN,
      date: getItem(STORAGE_KEYS.CAREER_DEADLINE, DEFAULT_CAREER_COUNTDOWN.date),
    }
  },
  saveCareerCountdown: (countdown: Countdown) => {
    if (isCountdown(countdown)) {
      setItem(STORAGE_KEYS.CAREER_COUNTDOWN, { title: countdown.title.trim(), date: countdown.date })
    }
  },

  getThesisCountdown: () => {
    const saved = getItem<unknown>(STORAGE_KEYS.THESIS_COUNTDOWN, null)
    if (isCountdown(saved)) return saved
    return { ...DEFAULT_THESIS_COUNTDOWN, date: StorageService.getThesisDraftDeadline() }
  },
  saveThesisCountdown: (countdown: Countdown) => {
    if (!isCountdown(countdown)) return

    const title = countdown.title.trim()
    const saved = getItem<unknown>(STORAGE_KEYS.THESIS_COUNTDOWN, null)
    // 归档后的送审日期应独立于后续论文目标。
    if (!isCountdown(saved) && title === DEFAULT_THESIS_COUNTDOWN.title) {
      StorageService.saveThesisDraftDeadline(countdown.date)
      return
    }

    setItem(STORAGE_KEYS.THESIS_COUNTDOWN, { title, date: countdown.date })
  },

  getThesisDraftDeadline: (): string => {
    const custom = getItem<string | null>(STORAGE_KEYS.THESIS_DRAFT_DEADLINE, null)
    if (custom) return custom
    const thesis = StorageService.getThesis()
    return thesis.blindReviewDate || DEFAULT_THESIS_COUNTDOWN.date
  },
  saveThesisDraftDeadline: (date: string) => {
    setItem(STORAGE_KEYS.THESIS_DRAFT_DEADLINE, date)
    const thesis = StorageService.getThesis()
    thesis.blindReviewDate = date
    StorageService.saveThesis(thesis)
  },
  getThesisDefenseDeadline: (): string => {
    const thesis = StorageService.getThesis()
    return thesis.defenseDate || '2027-05-20'
  },
  saveThesisDefenseDeadline: (date: string) => {
    const thesis = StorageService.getThesis()
    thesis.defenseDate = date
    StorageService.saveThesis(thesis)
  },

  // 毕业与科研数据
  getThesis: (): ThesisInfo => {
    const thesis = getItem(STORAGE_KEYS.THESIS, INITIAL_THESIS)
    if ((thesis.outlineVersion ?? 0) >= 1) return thesis

    // 旧数据升级目录与章节标题，保留已有字数、状态和自定义备注。
    return {
      ...thesis,
      title: THESIS_TITLE,
      outline: THESIS_OUTLINE,
      outlineVersion: 1,
      chapters: thesis.chapters.map((chapter, index) => ({
        ...chapter,
        title: THESIS_CHAPTER_TITLES[index] ?? chapter.title,
        notes: chapter.notes === LEGACY_CHAPTER_NOTES[index]
          ? THESIS_CHAPTER_NOTES[index]
          : chapter.notes,
      })),
    }
  },
  saveThesis: (thesis: ThesisInfo) => {
    setItem(STORAGE_KEYS.THESIS, thesis)
    if (thesis.blindReviewDate) {
      setItem(STORAGE_KEYS.THESIS_DRAFT_DEADLINE, thesis.blindReviewDate)
    }
  },

  getModels: (): ModelExperiment[] => upgradeResearchDefaults(getItem(STORAGE_KEYS.MODELS, INITIAL_MODELS), LEGACY_MODELS, INITIAL_MODELS),
  saveModels: (models: ModelExperiment[]) => setItem(STORAGE_KEYS.MODELS, models),

  getProjects: (): ResearchProject[] => upgradeResearchDefaults(getItem(STORAGE_KEYS.PROJECTS, INITIAL_PROJECTS), LEGACY_PROJECTS, INITIAL_PROJECTS),
  saveProjects: (projects: ResearchProject[]) => setItem(STORAGE_KEYS.PROJECTS, projects),

  getMilestones: (): MilestoneItem[] => getItem(STORAGE_KEYS.MILESTONES, INITIAL_MILESTONES),
  saveMilestones: (milestones: MilestoneItem[]) => setItem(STORAGE_KEYS.MILESTONES, milestones),
  getResearchProgress: (): ResearchProgress | null => parseResearchProgress(getItem<unknown>(STORAGE_KEYS.RESEARCH_PROGRESS, null)),
  saveResearchProgress: (progress: ResearchProgress) => setItem(STORAGE_KEYS.RESEARCH_PROGRESS, progress),

  // 刷题与复习
  getLeetCode: (): LeetCodeItem[] => getItem(STORAGE_KEYS.LEETCODE, INITIAL_LEETCODE),
  saveLeetCode: (items: LeetCodeItem[]) => setItem(STORAGE_KEYS.LEETCODE, items),

  getFlashcards: (): KnowledgeFlashcard[] => getItem(STORAGE_KEYS.FLASHCARDS, INITIAL_FLASHCARDS),
  saveFlashcards: (cards: KnowledgeFlashcard[]) => setItem(STORAGE_KEYS.FLASHCARDS, cards),

  // 生活与日常待办事项 (支持每日独立刷新与历史按天归档)
  getPlanTasks: (): PlanTask[] => getItem(STORAGE_KEYS.PLAN_TASKS, []),
  savePlanTasks: (tasks: PlanTask[]) => setItem(STORAGE_KEYS.PLAN_TASKS, tasks),

  getDashboardVisibility: (): DashboardVisibility => normalizeDashboardVisibility(getItem<unknown>(STORAGE_KEYS.DASHBOARD_VISIBILITY, null)),
  saveDashboardVisibility: (visibility: DashboardVisibility) => setItem(STORAGE_KEYS.DASHBOARD_VISIBILITY, normalizeDashboardVisibility(visibility)),

  getAllTop3: (): DailyTop3Item[] => {
    const list = getItem<DailyTop3Item[]>(STORAGE_KEYS.TOP3, [])
    const todayStr = getLocalDateKey()
    const fallbackDate = todayStr === '2026-09-26' ? '2026-09-25' : '2026-09-26'

    return list
      .filter((item) => {
        // 清理老旧版本硬编码注入的系统 mock 占位符，保持今日与历史记录绝对真实与纯净
        if (!item.date && (item.id === 'top-1' || item.id === 'top-2' || item.id === 'top-3')) {
          if (
            item.text.includes('晚上投递简历') ||
            item.text.includes('梳理地质参数') ||
            item.text.includes('整理实习项目细节') ||
            item.text.includes('力扣刷题')
          ) {
            return false
          }
        }
        return true
      })
      .map((item) => ({
        ...item,
        // 向下兼容用户自定义历史：自动归档在过去历史日，保证今天严格为全新空白
        date: item.date || fallbackDate,
      }))
  },

  // 获取指定日期的待办列表（默认返回今天的待办）
  getTop3: (dateStr?: string): DailyTop3Item[] => {
    const targetDate = dateStr || getLocalDateKey()
    const all = StorageService.getAllTop3()
    return all.filter((item) => item.date === targetDate)
  },

  // 获取指定日期的待办列表
  getTop3ByDate: (dateStr: string): DailyTop3Item[] => {
    return StorageService.getTop3(dateStr)
  },

  // 保存全量待办事项
  saveTop3: (top3: DailyTop3Item[]) => setItem(STORAGE_KEYS.TOP3, top3),

  // 保存或更新指定日期的待办事项（保留其他日期的历史待办）
  saveTop3ForDate: (dateStr: string, dateItems: DailyTop3Item[]) => {
    const all = StorageService.getAllTop3()
    const others = all.filter((item) => item.date !== dateStr)
    const normalizedDateItems = dateItems.map((item) => ({
      ...item,
      date: dateStr,
    }))
    StorageService.saveTop3([...others, ...normalizedDateItems])
  },

  getHabits: (): HabitItem[] => {
    const list = getItem<HabitItem[]>(STORAGE_KEYS.HABITS, INITIAL_HABITS)
    return StorageService.groupHabitsByCategory(list)
  },
  saveHabits: (habits: HabitItem[]) => {
    const sorted = StorageService.groupHabitsByCategory(habits)
    setItem(STORAGE_KEYS.HABITS, sorted)
  },
  groupHabitsByCategory: (list: HabitItem[]): HabitItem[] => {
    const categoryMap = new Map<string, HabitItem[]>()
    for (const habit of list) {
      const cat = habit.category?.trim() || '常规'
      if (!categoryMap.has(cat)) {
        categoryMap.set(cat, [])
      }
      categoryMap.get(cat)!.push(habit)
    }
    const result: HabitItem[] = []
    categoryMap.forEach((items) => {
      result.push(...items)
    })
    return result
  },

  getTimeBlocks: (): TimeBlockItem[] => getItem(STORAGE_KEYS.TIMEBLOCKS, INITIAL_TIMEBLOCKS),
  saveTimeBlocks: (blocks: TimeBlockItem[]) => setItem(STORAGE_KEYS.TIMEBLOCKS, blocks),

  getNotes: (): QuickCaptureNote[] => getItem(STORAGE_KEYS.NOTES, INITIAL_NOTES),
  saveNotes: (notes: QuickCaptureNote[]) => setItem(STORAGE_KEYS.NOTES, notes),

  getEnergyMoodLogs: (): EnergyMoodLog[] => getItem(STORAGE_KEYS.ENERGY_MOOD_LOGS, []),
  saveEnergyMoodLogs: (logs: EnergyMoodLog[]) => setItem(STORAGE_KEYS.ENERGY_MOOD_LOGS, logs),

  // 全量备份与恢复
  exportAllData: () => {
    const thesisCountdown = getItem<unknown>(STORAGE_KEYS.THESIS_COUNTDOWN, null)
    return {
      version: '3.0',
      exportDate: new Date().toISOString(),
      jobs: StorageService.getJobs(),
      thesis: StorageService.getThesis(),
      models: StorageService.getModels(),
      projects: StorageService.getProjects(),
      milestones: StorageService.getMilestones(),
      researchProgress: StorageService.getResearchProgress(),
      leetcode: StorageService.getLeetCode(),
      flashcards: StorageService.getFlashcards(),
      top3: StorageService.getTop3(),
      planTasks: StorageService.getPlanTasks(),
      dashboardVisibility: StorageService.getDashboardVisibility(),
      careerCountdown: StorageService.getCareerCountdown(),
      ...(isCountdown(thesisCountdown) ? { thesisCountdown } : {}),
      habits: StorageService.getHabits(),
      timeBlocks: StorageService.getTimeBlocks(),
      notes: StorageService.getNotes(),
      energyMoodLogs: StorageService.getEnergyMoodLogs(),
    }
  },

  importAllData: async (data: any) => {
    if (data.jobs) StorageService.saveJobs(data.jobs)
    if (data.thesis) StorageService.saveThesis(data.thesis)
    if (data.models) StorageService.saveModels(data.models)
    if (data.projects) StorageService.saveProjects(data.projects)
    if (data.milestones) StorageService.saveMilestones(data.milestones)
    const progress = parseResearchProgress(data.researchProgress)
    if (progress) StorageService.saveResearchProgress(progress)
    if (data.leetcode) StorageService.saveLeetCode(data.leetcode)
    if (data.flashcards) StorageService.saveFlashcards(data.flashcards)
    if (data.top3) StorageService.saveTop3(data.top3)
    if (data.planTasks) StorageService.savePlanTasks(data.planTasks)
    if (data.dashboardVisibility) StorageService.saveDashboardVisibility(data.dashboardVisibility)
    if (isCountdown(data.careerCountdown)) StorageService.saveCareerCountdown(data.careerCountdown)
    if (isCountdown(data.thesisCountdown)) {
      setItem(STORAGE_KEYS.THESIS_COUNTDOWN, data.thesisCountdown)
    }
    if (data.habits) StorageService.saveHabits(data.habits)
    if (data.timeBlocks) StorageService.saveTimeBlocks(data.timeBlocks)
    if (data.notes) StorageService.saveNotes(data.notes)
    if (data.energyMoodLogs) StorageService.saveEnergyMoodLogs(data.energyMoodLogs)

    if (isSupabaseConfigured()) {
      await StorageService.pushAllToCloud()
    }
  },

  resetToDefault: async () => {
    if (typeof window === 'undefined') return
    Object.values(STORAGE_KEYS).forEach((k) => localStorage.removeItem(k))
    if (isSupabaseConfigured()) {
      const supabase = getSupabase()
      if (supabase) {
        await supabase.from('workspace_storage').delete().neq('key', '')
      }
    }
    window.location.reload()
  },
}
