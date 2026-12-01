'use client'

import { useState, useEffect, useRef } from 'react'
import {
  Clock,
  Briefcase,
  GraduationCap,
  BookOpen,
  ArrowRight,
  TrendingUp,
  Layers,
  Edit3,
  Trash2,
  Plus,
  Check,
  Sparkles,
  ListTodo,
  AlertCircle,
  ExternalLink,
  ChevronDown,
  Calendar,
  X,
} from 'lucide-react'
import Link from 'next/link'
import { DEFAULT_CAREER_COUNTDOWN, StorageService } from '@/lib/storage'
import { PlanWindow } from '@/components/layout/plan-window'
import { DashboardDisplaySettings } from '@/components/dashboard/display-settings'
import { DashboardModule, DashboardModuleLayout } from '@/components/dashboard/module-layout'
import { DASHBOARD_MODULES, DEFAULT_DASHBOARD_VISIBILITY, type DashboardModuleId, type DashboardVisibility } from '@/lib/dashboard'
import { getThesisWordProgress } from '@/lib/thesis-progress'
import { getDaysLeft, getLocalDateKey, WORKSPACE_DEADLINES } from '@/lib/utils'
import {
  JobApplication,
  ThesisInfo,
  DailyTop3Item,
  LeetCodeItem,
  HabitItem,
  TaskPriority,
} from '@/types'
import { getJobStageBadge } from '@/lib/feishu-parser'

const PRIORITY_OPTIONS: { key: TaskPriority; label: string; desc: string; badgeClass: string; tabClass: string }[] = [
  {
    key: '重急',
    label: '重急',
    desc: '重要且紧急',
    badgeClass: 'bg-rose-950/85 text-rose-300 border-rose-600/70 shadow-[0_0_10px_rgba(244,63,94,0.35)]',
    tabClass: 'hover:bg-rose-950/60 hover:text-rose-300',
  },
  {
    key: '重缓',
    label: '重缓',
    desc: '重要不紧急',
    badgeClass: 'bg-amber-950/75 text-amber-300 border-amber-600/60 shadow-[0_0_8px_rgba(245,158,11,0.25)]',
    tabClass: 'hover:bg-amber-950/50 hover:text-amber-300',
  },
  {
    key: '轻急',
    label: '轻急',
    desc: '紧急不重要',
    badgeClass: 'bg-purple-950/75 text-purple-300 border-purple-600/60 shadow-[0_0_8px_rgba(168,85,247,0.25)]',
    tabClass: 'hover:bg-purple-950/50 hover:text-purple-300',
  },
  {
    key: '轻缓',
    label: '轻缓',
    desc: '不重要不紧急',
    badgeClass: 'bg-zinc-900/85 text-zinc-400 border-zinc-700/60',
    tabClass: 'hover:bg-zinc-800/50 hover:text-zinc-300',
  },
]

export default function DashboardPage() {
  const [jobs, setJobs] = useState<JobApplication[]>([])
  const [thesis, setThesis] = useState<ThesisInfo | null>(null)
  const [dailyTasks, setDailyTasks] = useState<DailyTop3Item[]>([])
  const [leetcode, setLeetcode] = useState<LeetCodeItem[]>([])
  const [habits, setHabits] = useState<HabitItem[]>([])
  const [careerTarget, setCareerTarget] = useState(DEFAULT_CAREER_COUNTDOWN)
  const [thesisDeadline, setThesisDeadline] = useState('2026-12-20')
  const [moduleVisibility, setModuleVisibility] = useState<DashboardVisibility>(DEFAULT_DASHBOARD_VISIBILITY)
  
  // 倒计时修改弹窗状态
  const [editingDeadline, setEditingDeadline] = useState<{
    type: 'career' | 'thesis'
    title: string
    currentDate: string
  } | null>(null)
  const [tempDate, setTempDate] = useState('')
  const [tempTitle, setTempTitle] = useState('')

  // 待办添加与编辑状态
  const [newTaskText, setNewTaskText] = useState('')
  const [newTaskPriority, setNewTaskPriority] = useState<TaskPriority>('重急')
  const [priorityFilter, setPriorityFilter] = useState<'all' | TaskPriority>('all')
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null)
  const [editingTaskText, setEditingTaskText] = useState('')
  const [isPriorityMenuOpen, setIsPriorityMenuOpen] = useState(false)
  const priorityMenuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (priorityMenuRef.current && !priorityMenuRef.current.contains(e.target as Node)) {
        setIsPriorityMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const loadData = () => {
    setJobs(StorageService.getJobs())
    setThesis(StorageService.getThesis())
    setDailyTasks(StorageService.getTop3())
    setLeetcode(StorageService.getLeetCode())
    setHabits(StorageService.getHabits())
    setCareerTarget(StorageService.getCareerCountdown())
    setThesisDeadline(StorageService.getThesisDraftDeadline())
    setModuleVisibility(StorageService.getDashboardVisibility())
  }

  useEffect(() => {
    loadData()
    window.addEventListener('workspace-data-updated', loadData)
    window.addEventListener('storage', loadData)
    return () => {
      window.removeEventListener('workspace-data-updated', loadData)
      window.removeEventListener('storage', loadData)
    }
  }, [])

  const handleOpenEditCareer = () => {
    const current = StorageService.getCareerCountdown()
    setTempDate(current.date)
    setTempTitle(current.title)
    setEditingDeadline({
      type: 'career',
      title: '编辑倒计时',
      currentDate: current.date,
    })
  }

  const toggleModule = (id: DashboardModuleId) => {
    const updated = { ...moduleVisibility, [id]: !moduleVisibility[id] }
    setModuleVisibility(updated)
    StorageService.saveDashboardVisibility(updated)
  }

  const setAllModules = (visible: boolean) => {
    const updated = Object.fromEntries(DASHBOARD_MODULES.map(({ id }) => [id, visible])) as DashboardVisibility
    setModuleVisibility(updated)
    StorageService.saveDashboardVisibility(updated)
  }

  const handleOpenEditThesis = () => {
    const current = StorageService.getThesisDraftDeadline()
    setTempDate(current)
    setEditingDeadline({
      type: 'thesis',
      title: '调整论文送审目标日期',
      currentDate: current,
    })
  }

  const handleSaveDeadline = () => {
    if (!tempDate || !editingDeadline) return
    if (editingDeadline.type === 'career') {
      if (!tempTitle.trim()) return
      StorageService.saveCareerCountdown({ title: tempTitle, date: tempDate })
    } else {
      StorageService.saveThesisDraftDeadline(tempDate)
    }
    loadData()
    setEditingDeadline(null)
    window.dispatchEvent(new CustomEvent('workspace-data-updated'))
  }

  const handleToggleTask = (id: string) => {
    const updated = dailyTasks.map((item) => (item.id === id ? { ...item, done: !item.done } : item))
    setDailyTasks(updated)
    StorageService.saveTop3ForDate(getLocalDateKey(), updated)
  }

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault()
    if (!newTaskText.trim()) return
    const newItem: DailyTop3Item = {
      id: `task-${Date.now()}`,
      text: newTaskText.trim(),
      done: false,
      date: getLocalDateKey(),
      priority: newTaskPriority,
      createdAt: new Date().toISOString(),
    }
    const updated = [...dailyTasks, newItem]
    setDailyTasks(updated)
    StorageService.saveTop3ForDate(getLocalDateKey(), updated)
    setNewTaskText('')
  }

  // 点击标签快速轮转四象限优先级
  const handleCyclePriority = (id: string, current?: TaskPriority) => {
    const cycleMap: Record<TaskPriority, TaskPriority> = {
      重急: '重缓',
      重缓: '轻急',
      轻急: '轻缓',
      轻缓: '重急',
    }
    const nextPriority = cycleMap[current || '重急']
    const updated = dailyTasks.map((item) => (item.id === id ? { ...item, priority: nextPriority } : item))
    setDailyTasks(updated)
    StorageService.saveTop3ForDate(getLocalDateKey(), updated)
  }

  const handleStartEditTask = (item: DailyTop3Item) => {
    setEditingTaskId(item.id)
    setEditingTaskText(item.text)
  }

  const handleSaveEditTask = (id: string) => {
    if (!editingTaskText.trim()) return
    const updated = dailyTasks.map((item) => (item.id === id ? { ...item, text: editingTaskText.trim() } : item))
    setDailyTasks(updated)
    StorageService.saveTop3ForDate(getLocalDateKey(), updated)
    setEditingTaskId(null)
  }

  const handleDeleteTask = (id: string) => {
    const updated = dailyTasks.filter((item) => item.id !== id)
    setDailyTasks(updated)
    StorageService.saveTop3ForDate(getLocalDateKey(), updated)
  }

  const careerCountdown = getDaysLeft(careerTarget.date)
  const thesisCountdown = getDaysLeft(thesisDeadline)

  const totalJobs = jobs.length
  const activeInterviews = jobs.filter((j) => ['interview1', 'interview2', 'hr'].includes(j.status))
  const offersCount = jobs.filter((j) => j.status === 'offer').length

  const { totalCurrentWords, percent: thesisPercent } = getThesisWordProgress(thesis?.chapters)
  
  const today = getLocalDateKey()
  const dueReviews = leetcode.filter((item) => item.nextReview <= today)

  const completedCount = dailyTasks.filter((t) => t.done).length
  const taskProgress = dailyTasks.length > 0 ? Math.round((completedCount / dailyTasks.length) * 100) : 0

  // 过滤后的任务列表
  const filteredTasks = priorityFilter === 'all'
    ? dailyTasks
    : dailyTasks.filter((t) => (t.priority || '重急') === priorityFilter)

  return (
    <div className="dashboard-container space-y-6 max-w-7xl mx-auto">
      {/* 顶部 Hero 横幅 - DeepSeek 风格高级深色大片 */}
      <div className="linear-card p-4 sm:p-8 rounded-3xl relative overflow-hidden border border-white/[0.08]">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 relative z-10">
          <div className="min-w-0">
            <div className="flex items-center gap-2 mb-3">
              <span className="w-2 h-2 rounded-full bg-white shadow-[0_0_8px_rgba(255,255,255,0.9)]" />
              <span className="min-w-0 text-xs font-mono font-medium text-zinc-300 tracking-wider uppercase">
                AI WORKSPACE OS · CONTROL CENTER
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold text-white tracking-tight">
              控制中枢 · Overview
            </h1>
            <p className="text-xs sm:text-sm text-zinc-400 mt-2 max-w-xl leading-relaxed">
              秋招求职管道推进 · 学术毕业论文攻坚 · 专注一天的核心节奏
            </p>
          </div>

          {/* 双核心关键倒计时胶囊 */}
          {(moduleVisibility.careerCountdown || moduleVisibility.thesisCountdown) && (
          <div className={`grid ${moduleVisibility.careerCountdown && moduleVisibility.thesisCountdown ? 'grid-cols-2' : 'grid-cols-1'} gap-3.5 sm:gap-4 shrink-0 w-full lg:w-auto`}>
            {/* 自定义倒计时 */}
            {moduleVisibility.careerCountdown && <button
              type="button"
              data-dashboard-module="careerCountdown"
              onClick={handleOpenEditCareer}
              className="p-4 sm:p-5 rounded-2xl bg-black/40 border border-white/[0.08] text-center hover:border-white/20 transition-all cursor-pointer sm:min-w-[155px]"
              title={`编辑倒计时 · ${careerTarget.title}`}
            >
              <span className="text-xs font-medium text-zinc-400 block mb-1 break-all">
                {careerTarget.title}
              </span>
              <div className="text-2xl sm:text-3xl font-bold font-mono text-white tracking-tight">
                {careerCountdown.days} <span className="text-sm sm:text-base font-medium text-zinc-300">天</span>
              </div>
              <span className="text-xs sm:text-sm text-zinc-400 block mt-1 font-mono">{careerTarget.date.replaceAll('-', '.')}</span>
            </button>}

            {/* 论文初稿完成送审倒计时 */}
            {moduleVisibility.thesisCountdown && <button
              type="button"
              data-dashboard-module="thesisCountdown"
              onClick={handleOpenEditThesis}
              className="p-4 sm:p-5 rounded-2xl bg-black/40 border border-white/[0.08] text-center hover:border-white/20 transition-all cursor-pointer sm:min-w-[155px]"
              title="点击调整论文送审目标日期"
            >
              <span className="text-xs font-medium text-zinc-400 block mb-1">
                初稿完成送审
              </span>
              <div className="text-2xl sm:text-3xl font-bold font-mono text-white tracking-tight">
                {thesisCountdown.days} <span className="text-sm sm:text-base font-medium text-zinc-300">天</span>
              </div>
              <span className="text-xs sm:text-sm text-zinc-400 block mt-1 font-mono">{thesisDeadline.replaceAll('-', '.')}</span>
            </button>}
          </div>
          )}
        </div>
      </div>

      <DashboardDisplaySettings visibility={moduleVisibility} onToggle={toggleModule} onSetAll={setAllModules} />

      {!DASHBOARD_MODULES.some(({ id }) => moduleVisibility[id]) && (
        <div className="rounded-3xl border border-dashed border-white/10 p-8 text-center sm:p-12">
          <Layers className="mx-auto mb-3 h-7 w-7 text-zinc-500" />
          <p className="text-sm font-medium text-zinc-200">只留你想看的内容</p>
          <p className="mt-2 text-xs text-zinc-500">在「自定义显示」中勾选模块，随时搭建你的控制中枢。</p>
          <button type="button" onClick={() => setAllModules(true)} className="mt-5 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-xs text-zinc-200 hover:bg-white/10">恢复全部显示</button>
        </div>
      )}

      {/* ===================== 核心模块：今日全天日程安排与核心待办 (支持四象限级别) ===================== */}
      <DashboardModuleLayout>
        {/* 模块开关关闭后，剩余卡片按实际高度自动补位。 */}
        {moduleVisibility.tasks && <DashboardModule id="tasks">
        <div className="min-w-0 linear-card p-4 sm:p-6 rounded-3xl space-y-5 border border-white/[0.08] flex flex-col">
          <div className="space-y-4">
            {/* 待办顶栏：标题、四象限筛选 Tab、达成度 */}
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3.5 flex-wrap gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <div className="shrink-0 p-2.5 rounded-2xl bg-white/[0.06] text-white border border-white/[0.1]">
                  <ListTodo className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-bold text-base sm:text-lg text-white tracking-tight flex flex-wrap items-center gap-2.5">
                    <span>今日安排与核心待办</span>
                    <span className="text-xs font-mono font-medium text-zinc-300 bg-white/[0.06] px-2.5 py-0.5 rounded-full border border-white/[0.1]">
                      {completedCount} / {dailyTasks.length} 完成
                    </span>
                  </h3>
                  <p className="text-xs text-zinc-400 mt-0.5">四象限优先级自选（重急 / 轻急 / 重缓 / 轻缓）</p>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {/* 查看历史待办日历 */}
                <button
                  type="button"
                  onClick={() => window.dispatchEvent(new CustomEvent('workspace-open-calendar'))}
                  className="flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium text-zinc-300 hover:text-white bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.09] transition-all cursor-pointer shadow-sm group"
                  title="点击查看往日历史待办与完成归档"
                >
                  <Calendar className="w-3.5 h-3.5 text-zinc-400 group-hover:text-white transition-colors" />
                  <span>历史待办日历</span>
                </button>

                {/* 四象限快速筛选胶囊 */}
                <div className="flex items-center gap-1 bg-black/40 p-1 rounded-full border border-white/[0.08] text-xs">
                  <button
                    onClick={() => setPriorityFilter('all')}
                    className={`px-3 py-1 rounded-full font-medium transition-all ${
                      priorityFilter === 'all'
                        ? 'bg-white text-black font-semibold shadow-sm'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    全部 ({dailyTasks.length})
                  </button>
                  {PRIORITY_OPTIONS.map((opt) => {
                    const count = dailyTasks.filter((t) => (t.priority || '重急') === opt.key).length
                    const isActive = priorityFilter === opt.key

                    return (
                      <button
                        key={opt.key}
                        onClick={() => setPriorityFilter(opt.key)}
                        className={`px-2.5 py-1 rounded-full font-medium transition-all ${
                          isActive
                            ? `${opt.badgeClass} font-bold`
                            : `text-zinc-400 ${opt.tabClass}`
                        }`}
                        title={opt.desc}
                      >
                        {opt.label} ({count})
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>

            {/* 达成度进度条 */}
            <div className="w-full bg-black/40 rounded-full h-1.5 overflow-hidden border border-white/[0.06]">
              <div
                className="h-full bg-gradient-to-r from-zinc-300 to-white rounded-full transition-all duration-500"
                style={{ width: `${taskProgress}%` }}
              />
            </div>

            {/* 任务列表：支持四象限标签显示、点击轮转、行内编辑、打勾、删除 */}
            <div className="space-y-2.5 pt-1">
              {filteredTasks.map((task) => {
                const priorityInfo = PRIORITY_OPTIONS.find((p) => p.key === (task.priority || '重急')) || PRIORITY_OPTIONS[0]

                return (
                  <div
                    key={task.id}
                    className={`p-3.5 sm:p-4 rounded-2xl border flex items-center gap-3.5 transition-all group ${
                      task.done
                        ? 'bg-white/[0.01] border-white/[0.04] opacity-50'
                        : 'bg-black/40 border-white/[0.07] hover:border-white/[0.16] hover:bg-white/[0.03]'
                    }`}
                  >
                    {/* 完成勾选方框 */}
                    <div
                      onClick={() => handleToggleTask(task.id)}
                      className={`w-5 h-5 rounded-md flex items-center justify-center border shrink-0 transition-colors cursor-pointer ${
                        task.done
                          ? 'bg-white border-white text-black'
                          : 'border-zinc-500 bg-transparent hover:border-zinc-300'
                      }`}
                    >
                      {task.done && <Check className="w-3.5 h-3.5 stroke-[3] text-black" />}
                    </div>

                    {/* 任务文本或编辑框 */}
                    {editingTaskId === task.id ? (
                      <div className="min-w-0 flex-1 flex flex-wrap gap-2">
                        <input
                          type="text"
                          value={editingTaskText}
                          onChange={(e) => setEditingTaskText(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleSaveEditTask(task.id)
                          }}
                          autoFocus
                          className="min-w-0 flex-1 px-3 py-1.5 text-xs sm:text-sm bg-black border border-white/30 rounded-xl text-white"
                        />
                        <button
                          onClick={() => handleSaveEditTask(task.id)}
                          className="px-4 py-1.5 linear-btn-primary text-xs font-semibold"
                        >
                          保存
                        </button>
                      </div>
                    ) : (
                      <span
                        onClick={() => handleToggleTask(task.id)}
                        className={`min-w-0 text-xs sm:text-sm flex-1 break-words cursor-pointer leading-relaxed ${
                          task.done ? 'line-through text-zinc-500' : 'text-zinc-200 font-medium'
                        }`}
                      >
                        {task.text}
                      </span>
                    )}

                    {/* 右侧区域：四象限级别徽章 + 编辑删除按钮，统一靠最右对齐 */}
                    <div className="flex items-center gap-2 shrink-0 ml-auto">
                      {/* 四象限级别徽章：仅显示 重急 / 轻急 / 重缓 / 轻缓 */}
                      <button
                        onClick={() => handleCyclePriority(task.id, task.priority)}
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold border transition-transform hover:scale-105 shrink-0 ${priorityInfo.badgeClass}`}
                        title={`当前等级: ${priorityInfo.desc}，点击切换级别`}
                      >
                        {priorityInfo.label}
                      </button>

                      {/* 编辑与删除操作 */}
                      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button
                          onClick={() => handleStartEditTask(task)}
                          className="p-1.5 text-zinc-400 hover:text-white rounded-lg hover:bg-white/[0.06] transition-colors"
                          title="编辑任务"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDeleteTask(task.id)}
                          className="p-1.5 text-zinc-500 hover:text-rose-400 rounded-lg hover:bg-white/[0.06] transition-colors"
                          title="删除任务"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                )
              })}

              {filteredTasks.length === 0 && (
                <div className="p-8 text-center text-zinc-500 border border-dashed border-white/[0.08] rounded-2xl space-y-1.5">
                  <p className="text-xs sm:text-sm text-zinc-300 font-medium">
                    {priorityFilter === 'all'
                      ? '今日暂无安排，在下方输入框添加一天的核心事项'
                      : `暂无【${priorityFilter}】级别的待办任务`}
                  </p>
                  <p className="text-[11px] text-zinc-500">
                    💡 每日控制中枢独立刷新，往日历史待办已自动妥善归档至日历，可随时查阅
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* 底部新增待办表单：回车直接添加，右侧设优先级下拉菜单 */}
          <form onSubmit={handleAddTask} className="pt-3 border-t border-white/[0.08]">
            <div className="flex items-center gap-2 sm:gap-2.5">
              <input
                type="text"
                value={newTaskText}
                onChange={(e) => setNewTaskText(e.target.value)}
                placeholder="安排今日新事项（按回车 Enter 添加）..."
                className="flex-1 min-w-0 px-4 py-2 sm:py-2.5 text-xs sm:text-sm rounded-full bg-black/40 border border-white/[0.1] text-white placeholder:text-zinc-500 focus:outline-none focus:border-white/30"
              />

              {/* 输入窗口右边的优先级下拉菜单 */}
              <div className="relative shrink-0" ref={priorityMenuRef}>
                <button
                  type="button"
                  onClick={() => setIsPriorityMenuOpen(!isPriorityMenuOpen)}
                  className={`flex items-center gap-1.5 px-3 sm:px-3.5 py-2 sm:py-2.5 rounded-full text-xs sm:text-sm border transition-all cursor-pointer ${
                    PRIORITY_OPTIONS.find((opt) => opt.key === newTaskPriority)?.badgeClass || ''
                  }`}
                  title="选择任务优先级"
                >
                  <span className="w-2 h-2 rounded-full bg-current shrink-0" />
                  <span className="font-semibold">{newTaskPriority}</span>
                  <span className="hidden md:inline opacity-85 text-xs font-normal">
                    ({PRIORITY_OPTIONS.find((opt) => opt.key === newTaskPriority)?.desc})
                  </span>
                  <ChevronDown className={`w-3.5 h-3.5 opacity-70 transition-transform duration-200 ${isPriorityMenuOpen ? 'rotate-180' : ''}`} />
                </button>

                {/* 展开的下拉菜单（向上弹出，避免被底部遮挡） */}
                {isPriorityMenuOpen && (
                  <div className="absolute bottom-full mb-2 right-0 sm:right-auto sm:left-0 w-60 rounded-2xl bg-[#0e121d] border border-white/10 shadow-2xl p-1.5 z-50 backdrop-blur-xl animate-in fade-in zoom-in-95 duration-100">
                    <div className="text-[10px] text-zinc-500 font-mono px-3 py-1.5 border-b border-white/[0.06] flex items-center justify-between">
                      <span>选择优先级</span>
                      <span>四象限法则</span>
                    </div>
                    <div className="space-y-1 mt-1">
                      {PRIORITY_OPTIONS.map((opt) => {
                        const isSelected = newTaskPriority === opt.key

                        return (
                          <button
                            key={opt.key}
                            type="button"
                            onClick={() => {
                              setNewTaskPriority(opt.key)
                              setIsPriorityMenuOpen(false)
                            }}
                            className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs sm:text-sm transition-all text-left ${
                              isSelected
                                ? `${opt.badgeClass} font-bold shadow-sm`
                                : 'text-zinc-300 hover:bg-white/[0.06] hover:text-white'
                            }`}
                          >
                            <div className="flex items-center gap-2">
                              <span className="w-2 h-2 rounded-full bg-current shrink-0" />
                              <span className="font-semibold">{opt.label}</span>
                              <span className="text-zinc-400 text-xs font-normal">({opt.desc})</span>
                            </div>
                            {isSelected && <Check className="w-3.5 h-3.5 text-current shrink-0" />}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </form>
        </div>

        </DashboardModule>}

        {moduleVisibility.plans && <DashboardModule id="plans"><PlanWindow /></DashboardModule>}

      {/* 推进与复习速览 */}
          {/* 进度概览卡片 —— 带有精致色彩的品牌化指标 */}
          {moduleVisibility.overview && <DashboardModule id="overview">
          <div className="linear-card p-4 sm:p-6 rounded-3xl space-y-4 border border-white/[0.08]">
            <div className="border-b border-white/[0.06] pb-3">
              <h3 className="font-bold text-sm sm:text-base text-white flex items-center gap-2 tracking-tight">
                <Layers className="w-4 h-4 text-zinc-300" />
                全系统推进概览
              </h3>
            </div>

            <div className="space-y-2.5">
              {/* 秋招企业卡片 (Sky Blue + Emerald Offer) */}
              <Link
                href="/career"
                className="p-3.5 rounded-2xl bg-black/40 hover:bg-white/[0.04] border border-white/[0.06] flex items-center justify-between transition-colors group"
              >
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-xl bg-sky-500/10 text-sky-400 border border-sky-500/25 flex items-center justify-center shadow-sm shrink-0">
                    <Briefcase className="w-4 h-4" />
                  </div>
                  <span className="text-xs sm:text-sm text-zinc-200 font-medium">秋招投递企业</span>
                </div>
                <div className="flex items-center gap-2 text-right">
                  <div>
                    <span className="text-xs sm:text-sm font-semibold font-mono text-white">
                      {totalJobs} 家
                    </span>
                    <span className="text-xs font-mono font-bold text-emerald-400 ml-1.5">
                      ({offersCount} Offer)
                    </span>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-zinc-500 group-hover:translate-x-1 transition-transform" />
                </div>
              </Link>

              {/* 硕士论文卡片 (Indigo + Cyan Accent) */}
              <Link
                href="/research"
                className="p-3.5 rounded-2xl bg-black/40 hover:bg-white/[0.04] border border-white/[0.06] flex items-center justify-between transition-colors group"
              >
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-xl bg-indigo-500/10 text-indigo-400 border border-indigo-500/25 flex items-center justify-center shadow-sm shrink-0">
                    <GraduationCap className="w-4 h-4" />
                  </div>
                  <span className="text-xs sm:text-sm text-zinc-200 font-medium">硕士论文进度</span>
                </div>
                <div className="flex items-center gap-2 text-right">
                  <div>
                    <span className="text-xs sm:text-sm font-bold font-mono text-indigo-300">
                      {thesisPercent}%
                    </span>
                    <span className="text-xs font-mono text-zinc-400 ml-1">
                      ({totalCurrentWords}字)
                    </span>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-zinc-500 group-hover:translate-x-1 transition-transform" />
                </div>
              </Link>

              {/* 知识库入口 */}
              <Link
                href="/knowledge"
                className="p-3.5 rounded-2xl bg-black/40 hover:bg-white/[0.04] border border-white/[0.06] flex items-center justify-between transition-colors group"
              >
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/25 flex items-center justify-center shadow-sm shrink-0">
                    <BookOpen className="w-4 h-4" />
                  </div>
                  <span className="text-xs sm:text-sm text-zinc-200 font-medium">知识库</span>
                </div>
                <div className="flex items-center gap-2 text-right">
                  <span className="text-xs sm:text-sm font-bold font-mono text-amber-300">
                    进入知识库
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-zinc-500 group-hover:translate-x-1 transition-transform" />
                </div>
              </Link>
            </div>

            <Link
              href="/career/analytics"
              className="w-full py-2.5 rounded-full linear-btn-secondary text-xs sm:text-sm font-medium flex items-center justify-center gap-2 transition-all"
            >
              <TrendingUp className="w-4 h-4 text-emerald-400" />
              <span>进入秋招量化大屏</span>
            </Link>
          </div>

          </DashboardModule>}

          {/* 专属：力扣算法到期复习速览 (与面试完全拆开独立) */}
          {moduleVisibility.reviews && <DashboardModule id="reviews">
          <div className="linear-card p-4 sm:p-6 rounded-3xl space-y-3.5 border border-white/[0.08] text-xs sm:text-sm">
            <div className="flex flex-wrap gap-2 items-center justify-between border-b border-white/[0.06] pb-2.5">
              <h4 className="font-bold text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-400" />
                力扣算法到期复习速览
              </h4>
              <Link href="/knowledge/review" className="text-xs text-zinc-400 hover:text-white flex items-center gap-1">
                <span>全部题库</span>
                <ExternalLink className="w-3 h-3" />
              </Link>
            </div>

            <div className="space-y-2">
              {dueReviews.length > 0 ? (
                dueReviews.slice(0, 4).map((item) => {
                  const diffBadge = item.difficulty === 'Easy'
                    ? 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20'
                    : item.difficulty === 'Medium'
                    ? 'text-amber-400 bg-amber-500/10 border-amber-500/20'
                    : 'text-rose-400 bg-rose-500/10 border-rose-500/20'

                  return (
                    <Link
                      key={item.id}
                      href="/knowledge/review"
                      className="p-3 rounded-2xl bg-black/40 border border-white/[0.06] hover:border-white/[0.14] transition-colors flex items-center justify-between gap-2 group"
                    >
                      <div className="min-w-0 flex items-center gap-2">
                        <span className="text-white font-mono font-semibold">#{item.number}</span>
                        <span className="text-zinc-200 truncate group-hover:text-white transition-colors">{item.title}</span>
                      </div>
                      <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium border shrink-0 ${diffBadge}`}>
                        {item.difficulty === 'Easy' ? '简单' : item.difficulty === 'Medium' ? '中等' : '困难'}
                      </span>
                    </Link>
                  )
                })
              ) : (
                <div className="py-4 text-center text-zinc-500 text-xs">
                  🎉 今日暂无到期 LeetCode 复习题，状态极佳！
                </div>
              )}
            </div>
          </div>
          </DashboardModule>}

      {/* 面试与论文章节 */}
        {/* 近期紧要面试排期 (专属面试板块) */}
        {moduleVisibility.interviews && <DashboardModule id="interviews">
        <div className="linear-card p-4 sm:p-6 rounded-3xl space-y-4 border border-white/[0.08]">
          <div className="flex flex-wrap gap-2 items-center justify-between border-b border-white/[0.06] pb-3">
            <h3 className="font-bold text-sm sm:text-base text-white flex items-center gap-2 tracking-tight">
              <Clock className="w-4 h-4 text-amber-400" />
              面试中流程 ({activeInterviews.length})
            </h3>
            <Link href="/career" className="text-xs sm:text-sm text-zinc-400 hover:text-white hover:underline">
              进入秋招管家
            </Link>
          </div>

          <div className="space-y-2.5 max-h-[290px] overflow-y-auto pr-1.5">
            {activeInterviews.map((job) => {
              const latestIv = job.interviews?.[job.interviews.length - 1]

              return (
                <div
                  key={job.id}
                  className="p-3.5 rounded-2xl bg-black/40 border border-white/[0.06] flex items-center justify-between text-xs sm:text-sm gap-2 hover:border-white/10 transition-colors"
                >
                  <div className="min-w-0">
                    <h5 className="font-bold text-white truncate">{job.company}</h5>
                    <p className="text-xs text-zinc-400 truncate">{job.role} · {job.location || 'Base 未填'}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="font-medium text-amber-300 bg-amber-500/10 px-3 py-1 rounded-full text-xs border border-amber-500/25">
                      {latestIv?.round || getJobStageBadge(job).text}
                    </span>
                  </div>
                </div>
              )
            })}

            {activeInterviews.length === 0 && (
              <p className="text-xs sm:text-sm text-zinc-500 py-8 text-center">暂无待面试记录（可在秋招管家导入或新增）</p>
            )}
          </div>
        </div>

        </DashboardModule>}

        {/* 论文写作章节进展 (展示全部章节，删除前面的 01. 序号) */}
        {moduleVisibility.chapters && <DashboardModule id="chapters">
        <div className="linear-card p-4 sm:p-6 rounded-3xl space-y-4 border border-white/[0.08]">
          <div className="flex flex-wrap gap-2 items-center justify-between border-b border-white/[0.06] pb-3">
            <h3 className="font-bold text-sm sm:text-base text-white flex items-center gap-2 tracking-tight">
              <GraduationCap className="w-4 h-4 text-indigo-400" />
              学位论文章节进展 ({thesis?.chapters.length || 0}章全景)
            </h3>
            <Link href="/research" className="text-xs sm:text-sm text-zinc-400 hover:text-white hover:underline">
              进入硕士毕业管理
            </Link>
          </div>

          <div className="space-y-3 max-h-[290px] overflow-y-auto pr-1">
            {thesis?.chapters.map((ch) => {
              const p = ch.targetWords > 0 ? Math.min(100, Math.round((ch.currentWords / ch.targetWords) * 100)) : 0

              return (
                <div key={ch.id} className="space-y-1.5 text-xs sm:text-sm p-2 rounded-xl bg-black/20 hover:bg-black/40 transition-colors">
                  <div className="flex items-center justify-between gap-2">
                    {/* 直接显示章节标题，删除了前面的 01. 序号 */}
                    <span className="font-medium text-zinc-200 truncate max-w-[240px] sm:max-w-[320px]">
                      {ch.title}
                    </span>
                    <span className="font-mono text-zinc-400 shrink-0 text-xs">
                      <strong className="text-white">{p}%</strong> ({ch.currentWords}字)
                    </span>
                  </div>
                  <div className="w-full bg-black/50 rounded-full h-1.5 overflow-hidden border border-white/[0.06]">
                    <div
                      className="h-full bg-gradient-to-r from-indigo-400 to-white rounded-full transition-all duration-300"
                      style={{ width: `${p}%` }}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        </div>
        </DashboardModule>}
      </DashboardModuleLayout>

      {/* 修改倒计时目标日期轻量模态框 */}
      {editingDeadline && (
        <div className="!mt-0 fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-[#0e121a] border border-white/[0.12] rounded-2xl p-5 w-full max-w-sm shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Calendar className="w-4 h-4 text-cyan-400" />
                <span>{editingDeadline.title}</span>
              </h3>
              <button
                onClick={() => setEditingDeadline(null)}
                className="p-1 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.08] transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              {editingDeadline.type === 'career' && (
                <label className="block space-y-2 text-xs text-zinc-400">
                  <span>倒计时名称</span>
                  <input
                    type="text"
                    value={tempTitle}
                    onChange={(e) => setTempTitle(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm bg-black/50 border border-white/[0.1] rounded-xl text-white focus:outline-none focus:border-white/30"
                  />
                </label>
              )}
              <label htmlFor="dashboard-deadline-date" className="text-xs text-zinc-400 block">选择新的截止/目标日期：</label>
              <input
                id="dashboard-deadline-date"
                type="date"
                value={tempDate}
                onChange={(e) => setTempDate(e.target.value)}
                className="w-full px-3.5 py-2 text-sm bg-black/50 border border-white/[0.1] rounded-xl text-white focus:outline-none focus:border-white/30 font-mono"
              />
              {tempDate && (
                <p className="text-[11px] text-zinc-500 font-mono">
                  设定后距今倒计：{getDaysLeft(tempDate).days} 天
                </p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/[0.06]">
              <button
                onClick={() => setEditingDeadline(null)}
                className="px-3 py-1.5 text-xs text-zinc-400 hover:text-white rounded-lg transition-colors"
              >
                取消
              </button>
              <button
                onClick={handleSaveDeadline}
                disabled={!tempDate || (editingDeadline.type === 'career' && !tempTitle.trim())}
                className="disabled:opacity-50 disabled:cursor-not-allowed px-4 py-1.5 text-xs font-semibold linear-btn-primary rounded-full flex items-center gap-1.5 shadow-md"
              >
                <Check className="w-3.5 h-3.5" />
                <span>确认修改</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
