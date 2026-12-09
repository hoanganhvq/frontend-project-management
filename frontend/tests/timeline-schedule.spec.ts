import { expect, test } from '@playwright/test'
import type { TaskScheduleBatchUpdateRequest } from '../src/api/models'

test('dragging a timeline task enables saving and reload shows the saved dates', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const dateFromToday = (offset: number) => {
    const date = new Date()
    date.setDate(date.getDate() + offset)
    return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-')
  }
  const user = { id: 1, name: 'Alice', email: 'alice@example.test', role: 'USER' }
  const task = {
    id: 7, projectId: 4, title: 'Implement accounts', description: '',
    startDate: dateFromToday(-10), endDate: dateFromToday(-8),
    progress: 0, priority: 'medium', status: 'todo', assignees: [],
  }
  const writes: TaskScheduleBatchUpdateRequest[] = []
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname
    if (!path.startsWith('/api/')) return route.continue()
    switch (path) {
      case '/api/auth/me':
        return route.fulfill({ json: user })
      case '/api/projectmembers/projects':
        return route.fulfill({ json: [{ id: 4, canEditSchedule: true }] })
      case '/api/projects/4':
        return route.fulfill({ json: { id: 4, name: 'Timeline project', owner: user, status: 'in_progress' } })
      case '/api/tasks/project/4':
        return route.fulfill({ json: [task] })
      case '/api/tasks/schedule': {
        expect(route.request().method()).toBe('PUT')
        const update: TaskScheduleBatchUpdateRequest = route.request().postDataJSON()
        writes.push(update)
        task.startDate = update.tasks[0].startDate
        task.endDate = update.tasks[0].endDate
        return route.fulfill({ json: [task] })
      }
      default:
        return route.fulfill({ json: [] })
    }
  })

  await page.goto('/timeline')
  await page.getByRole('button', { name: 'Week', exact: true }).click()
  await page.getByRole('button', { name: 'Edit timeline' }).click()
  const save = page.getByRole('button', { name: 'Save changes' })
  await expect(save).toBeDisabled()

  const bar = page.locator('.gantt_task_line[data-task-id="7"]')
  await bar.scrollIntoViewIfNeeded()
  const before = (await bar.boundingBox())!
  const x = before.x + before.width / 2
  const y = before.y + before.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + before.width, y)
  await page.mouse.up()

  await expect(save).toBeEnabled()
  await save.click()
  await expect(page.getByRole('button', { name: 'Edit timeline' })).toBeVisible()
  expect(writes).toEqual([{
    projectId: 4,
    tasks: [{ taskId: 7, startDate: dateFromToday(-7), endDate: dateFromToday(-5) }],
  }])

  await page.reload()
  await page.getByRole('button', { name: 'Week', exact: true }).click()
  await bar.scrollIntoViewIfNeeded()
  const after = (await bar.boundingBox())!
  expect(after.x - before.x).toBeCloseTo(before.width, -1)
})
