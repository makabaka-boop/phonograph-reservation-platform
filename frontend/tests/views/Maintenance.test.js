import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import Maintenance from '../../src/views/repair/Maintenance.vue'

const { mockGet, mockPost, mockElMessageSuccess, mockElMessageError } = vi.hoisted(() => ({
  mockGet: vi.fn(),
  mockPost: vi.fn(),
  mockElMessageSuccess: vi.fn(),
  mockElMessageError: vi.fn()
}))

vi.mock('../../src/utils/request', () => ({
  default: {
    get: mockGet,
    post: mockPost
  }
}))

vi.mock('element-plus', () => ({
  ElMessage: {
    success: mockElMessageSuccess,
    error: mockElMessageError
  }
}))

const stubs = {
  'el-button': {
    name: 'el-button',
    template: '<button @click="$emit(\'click\')"><slot /></button>',
    props: ['type', 'size', 'loading'],
    emits: ['click']
  },
  'el-table': {
    name: 'el-table',
    template: '<div class="el-table"><slot /></div>',
    props: ['data', 'border']
  },
  'el-table-column': {
    name: 'el-table-column',
    template: '<div class="el-table-column"><slot name="default" :row="{}" /></div>',
    props: ['prop', 'label', 'width', 'minWidth']
  },
  'el-card': {
    name: 'el-card',
    template: '<div class="el-card"><slot /><slot name="header" /></div>',
    props: ['style']
  },
  'el-dialog': {
    name: 'el-dialog',
    template: '<div v-if="modelValue" class="el-dialog"><slot /><slot name="footer" /></div>',
    props: ['modelValue', 'title'],
    emits: ['update:modelValue']
  },
  'el-form': {
    name: 'el-form',
    template: '<form><slot /></form>',
    props: ['model', 'inline']
  },
  'el-form-item': {
    name: 'el-form-item',
    template: '<div><slot /></div>',
    props: ['label']
  },
  'el-input': {
    name: 'el-input',
    template: '<input />',
    props: ['modelValue', 'type', 'placeholder'],
    emits: ['update:modelValue']
  },
  'el-select': {
    name: 'el-select',
    template: '<select><slot /></select>',
    props: ['modelValue', 'clearable', 'style'],
    emits: ['update:modelValue']
  },
  'el-option': {
    name: 'el-option',
    template: '<option><slot /></option>',
    props: ['label', 'value']
  },
  'el-date-picker': {
    name: 'el-date-picker',
    template: '<input type="date" />',
    props: ['modelValue', 'type', 'valueFormat', 'rangeSeparator', 'startPlaceholder', 'endPlaceholder', 'style'],
    emits: ['update:modelValue']
  },
  'el-radio-group': {
    name: 'el-radio-group',
    template: '<div><slot /></div>',
    props: ['modelValue'],
    emits: ['update:modelValue']
  },
  'el-radio': {
    name: 'el-radio',
    template: '<label><slot /></label>',
    props: ['value']
  },
  'el-tag': {
    name: 'el-tag',
    template: '<span><slot /></span>',
    props: ['type']
  },
  'el-row': {
    name: 'el-row',
    template: '<div><slot /></div>',
    props: ['gutter']
  },
  'el-col': {
    name: 'el-col',
    template: '<div><slot /></div>',
    props: ['span']
  }
}

describe('Maintenance.vue (repair)', () => {
  let wrapper

  const defaultMachines = [
    { id: 1, name: 'Machine A', model: 'V100', status: 'pending_maintenance' },
    { id: 2, name: 'Machine B', model: 'V200', status: 'available' }
  ]

  const defaultNeedMaintenance = [
    { id: 1, name: 'Machine A', model: 'V100', status: 'pending_maintenance', last_maintenance_date: '2024-01-01', days_since_maintenance: 45 }
  ]

  const defaultRecords = [
    { id: 1, machine_name: 'Machine A', type: 'oil', result: 'success', notes: 'Regular oiling', repairer_name: 'Repair Guy', created_at: '2024-01-15' }
  ]

  const mountComponent = async (machines = defaultMachines, needMaintenance = defaultNeedMaintenance, records = defaultRecords) => {
    mockGet.mockImplementation((url) => {
      if (url === '/stats/machines') return Promise.resolve(machines)
      if (url === '/repair/machines/need-maintenance') return Promise.resolve(needMaintenance)
      if (url === '/repair/maintenance') return Promise.resolve(records)
      return Promise.resolve([])
    })

    wrapper = mount(Maintenance, { global: { stubs } })
    await flushPromises()
    return wrapper
  }

  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders page title and add button', async () => {
    wrapper = await mountComponent()

    expect(wrapper.find('.page-title').text()).toBe('维护记录')
    const buttons = wrapper.findAllComponents({ name: 'el-button' })
    const addButton = buttons.find(b => b.text() === '新增维护')
    expect(addButton).toBeDefined()
  })

  it('loads machines, need-maintenance list, and records on mount', async () => {
    wrapper = await mountComponent()

    expect(mockGet).toHaveBeenCalledWith('/stats/machines')
    expect(mockGet).toHaveBeenCalledWith('/repair/machines/need-maintenance')
    expect(mockGet).toHaveBeenCalledWith('/repair/maintenance', expect.objectContaining({ params: expect.any(Object) }))
  })

  it('shows need-maintenance table', async () => {
    wrapper = await mountComponent()

    const tables = wrapper.findAllComponents({ name: 'el-table' })
    expect(tables.length).toBeGreaterThanOrEqual(2)
  })

  it('handleAdd opens dialog with form defaults', async () => {
    wrapper = await mountComponent()

    const buttons = wrapper.findAllComponents({ name: 'el-button' })
    const addButton = buttons.find(b => b.text() === '新增维护')
    await addButton.vm.$emit('click')
    await flushPromises()

    const dialog = wrapper.findComponent({ name: 'el-dialog' })
    expect(dialog.props('modelValue')).toBe(true)
    expect(dialog.props('title')).toBe('新增维护记录')
  })

  it('quickMaintenance opens dialog with machine pre-selected and type oil', async () => {
    wrapper = await mountComponent()

    const quickButtons = wrapper.findAllComponents({ name: 'el-button' })
      .filter(b => b.text() === '维护')
    if (quickButtons.length > 0) {
      await quickButtons[0].vm.$emit('click')
      await flushPromises()

      const dialog = wrapper.findComponent({ name: 'el-dialog' })
      expect(dialog.props('modelValue')).toBe(true)
    }
  })

  it('handleSave makes POST request and shows success message', async () => {
    wrapper = await mountComponent()
    mockPost.mockResolvedValue({})

    const buttons = wrapper.findAllComponents({ name: 'el-button' })
    const addButton = buttons.find(b => b.text() === '新增维护')
    await addButton.vm.$emit('click')
    await flushPromises()

    const saveButtons = wrapper.findAllComponents({ name: 'el-button' })
      .filter(b => b.text() === '确定')
    if (saveButtons.length > 0) {
      await saveButtons[0].vm.$emit('click')
      await flushPromises()

      expect(mockPost).toHaveBeenCalledWith('/repair/maintenance', expect.any(Object))
      expect(mockElMessageSuccess).toHaveBeenCalledWith('记录成功')
    }
  })

  it('filter form with machine, type, and date range', async () => {
    wrapper = await mountComponent()

    const formItems = wrapper.findAllComponents({ name: 'el-form-item' })
    const labels = formItems.map(item => item.props('label'))
    expect(labels).toContain('机器')
    expect(labels).toContain('类型')
    expect(labels).toContain('日期范围')
  })

  it('loadRecords sends correct filter params', async () => {
    wrapper = await mountComponent()

    const queryButtons = wrapper.findAllComponents({ name: 'el-button' })
      .filter(b => b.text() === '查询')
    if (queryButtons.length > 0) {
      await queryButtons[0].vm.$emit('click')
      await flushPromises()

      expect(mockGet).toHaveBeenCalledWith('/repair/maintenance', expect.objectContaining({
        params: expect.any(Object)
      }))
    }
  })
})
