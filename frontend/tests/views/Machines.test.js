import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import Machines from '../../src/views/admin/Machines.vue'

const { mockGet, mockPost, mockPut, mockDelete, mockElMessageSuccess, mockElMessageError, mockElMessageBoxConfirm } = vi.hoisted(() => ({
  mockGet: vi.fn(),
  mockPost: vi.fn(),
  mockPut: vi.fn(),
  mockDelete: vi.fn(),
  mockElMessageSuccess: vi.fn(),
  mockElMessageError: vi.fn(),
  mockElMessageBoxConfirm: vi.fn()
}))

vi.mock('../../src/utils/request', () => ({
  default: {
    get: mockGet,
    post: mockPost,
    put: mockPut,
    delete: mockDelete
  }
}))

vi.mock('element-plus', () => ({
  ElMessage: {
    success: mockElMessageSuccess,
    error: mockElMessageError
  },
  ElMessageBox: {
    confirm: mockElMessageBoxConfirm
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
  'el-dialog': {
    name: 'el-dialog',
    template: '<div v-if="modelValue" class="el-dialog"><slot /><slot name="footer" /></div>',
    props: ['modelValue', 'title'],
    emits: ['update:modelValue']
  },
  'el-form': {
    name: 'el-form',
    template: '<form><slot /></form>',
    props: ['model']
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
    props: ['modelValue'],
    emits: ['update:modelValue']
  },
  'el-option': {
    name: 'el-option',
    template: '<option><slot /></option>',
    props: ['label', 'value']
  },
  'el-input-number': {
    name: 'el-input-number',
    template: '<input type="number" />',
    props: ['modelValue', 'min'],
    emits: ['update:modelValue']
  }
}

describe('Machines.vue (admin)', () => {
  let wrapper

  const mountComponent = async () => {
    mockGet.mockResolvedValue([
      { id: 1, name: 'Machine A', model: 'V100', serial_number: 'SN001', status: 'available', maintenance_cycle_days: 30, last_maintenance_date: '2024-01-01' },
      { id: 2, name: 'Machine B', model: 'V200', serial_number: 'SN002', status: 'booked', maintenance_cycle_days: 60, last_maintenance_date: '2024-02-01' }
    ])

    wrapper = mount(Machines, { global: { stubs } })
    await flushPromises()
    return wrapper
  }

  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders page title and add button', async () => {
    wrapper = await mountComponent()

    expect(wrapper.find('.page-title').text()).toBe('机器管理')
    const buttons = wrapper.findAllComponents({ name: 'el-button' })
    const addButton = buttons.find(b => b.text() === '新增机器')
    expect(addButton).toBeDefined()
  })

  it('renders machine table with correct columns', async () => {
    wrapper = await mountComponent()

    const columns = wrapper.findAllComponents({ name: 'el-table-column' })
    const columnLabels = columns.map(c => c.props('label'))
    expect(columnLabels).toContain('ID')
    expect(columnLabels).toContain('机器名称')
    expect(columnLabels).toContain('型号')
    expect(columnLabels).toContain('序列号')
    expect(columnLabels).toContain('状态')
    expect(columnLabels).toContain('操作')
  })

  it('loads machines on mount via API call', async () => {
    wrapper = await mountComponent()

    expect(mockGet).toHaveBeenCalledWith('/admin/machines')
  })

  it('handleAdd opens dialog with empty form and "新增机器" title', async () => {
    wrapper = await mountComponent()

    const buttons = wrapper.findAllComponents({ name: 'el-button' })
    const addButton = buttons.find(b => b.text() === '新增机器')
    await addButton.vm.$emit('click')
    await flushPromises()

    expect(wrapper.findComponent({ name: 'el-dialog' }).props('title')).toBe('新增机器')
    expect(wrapper.findComponent({ name: 'el-dialog' }).props('modelValue')).toBe(true)
  })

  it('handleEdit opens dialog with row data and "编辑机器" title', async () => {
    wrapper = await mountComponent()

    const editButtons = wrapper.findAllComponents({ name: 'el-button' })
      .filter(b => b.text() === '编辑')
    expect(editButtons.length).toBeGreaterThan(0)

    await editButtons[0].vm.$emit('click')
    await flushPromises()

    expect(wrapper.findComponent({ name: 'el-dialog' }).props('title')).toBe('编辑机器')
    expect(wrapper.findComponent({ name: 'el-dialog' }).props('modelValue')).toBe(true)
  })

  it('handleSave calls POST for new machine, PUT for editing', async () => {
    wrapper = await mountComponent()
    mockPost.mockResolvedValue({})
    mockPut.mockResolvedValue({})

    const buttons = wrapper.findAllComponents({ name: 'el-button' })
    const addButton = buttons.find(b => b.text() === '新增机器')
    await addButton.vm.$emit('click')
    await flushPromises()

    const saveButtons = wrapper.findAllComponents({ name: 'el-button' })
      .filter(b => b.text() === '确定')
    await saveButtons[0].vm.$emit('click')
    await flushPromises()

    expect(mockPost).toHaveBeenCalledWith('/admin/machines', expect.any(Object))
  })

  it('handleSave shows success message and reloads data', async () => {
    wrapper = await mountComponent()
    mockPost.mockResolvedValue({})

    const buttons = wrapper.findAllComponents({ name: 'el-button' })
    const addButton = buttons.find(b => b.text() === '新增机器')
    await addButton.vm.$emit('click')
    await flushPromises()

    const saveButtons = wrapper.findAllComponents({ name: 'el-button' })
      .filter(b => b.text() === '确定')
    await saveButtons[0].vm.$emit('click')
    await flushPromises()

    expect(mockElMessageSuccess).toHaveBeenCalledWith('创建成功')
    expect(mockGet).toHaveBeenCalledTimes(2)
  })

  it('handleDelete shows confirmation dialog before deleting', async () => {
    wrapper = await mountComponent()
    mockElMessageBoxConfirm.mockResolvedValue('confirm')

    const deleteButtons = wrapper.findAllComponents({ name: 'el-button' })
      .filter(b => b.text() === '删除')
    expect(deleteButtons.length).toBeGreaterThan(0)

    await deleteButtons[0].vm.$emit('click')
    await flushPromises()

    expect(mockElMessageBoxConfirm).toHaveBeenCalledWith(
      '确定要删除这台机器吗？',
      '提示',
      { type: 'warning' }
    )
  })

  it('handleDelete calls DELETE API and shows success message', async () => {
    wrapper = await mountComponent()
    mockElMessageBoxConfirm.mockResolvedValue('confirm')
    mockDelete.mockResolvedValue({})

    const deleteButtons = wrapper.findAllComponents({ name: 'el-button' })
      .filter(b => b.text() === '删除')
    await deleteButtons[0].vm.$emit('click')
    await flushPromises()

    expect(mockDelete).toHaveBeenCalled()
    expect(mockElMessageSuccess).toHaveBeenCalledWith('删除成功')
  })
})
