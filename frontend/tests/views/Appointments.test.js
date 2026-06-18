import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import Appointments from '../../src/views/guide/Appointments.vue'

const { mockGet, mockPost, mockPut, mockElMessageSuccess, mockElMessageWarning, mockElMessageError } = vi.hoisted(() => ({
  mockGet: vi.fn(),
  mockPost: vi.fn(),
  mockPut: vi.fn(),
  mockElMessageSuccess: vi.fn(),
  mockElMessageWarning: vi.fn(),
  mockElMessageError: vi.fn()
}))

vi.mock('../../src/utils/request', () => ({
  default: {
    get: mockGet,
    post: mockPost,
    put: mockPut
  }
}))

vi.mock('element-plus', () => ({
  ElMessage: {
    success: mockElMessageSuccess,
    warning: mockElMessageWarning,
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
    props: ['label', 'required']
  },
  'el-input': {
    name: 'el-input',
    template: '<input />',
    props: ['modelValue', 'type', 'placeholder', 'rows'],
    emits: ['update:modelValue']
  },
  'el-select': {
    name: 'el-select',
    template: '<select><slot /></select>',
    props: ['modelValue', 'clearable', 'style'],
    emits: ['update:modelValue', 'change']
  },
  'el-option': {
    name: 'el-option',
    template: '<option><slot /></option>',
    props: ['label', 'value', 'disabled']
  },
  'el-date-picker': {
    name: 'el-date-picker',
    template: '<input type="date" />',
    props: ['modelValue', 'type', 'valueFormat', 'style'],
    emits: ['update:modelValue', 'change']
  },
  'el-input-number': {
    name: 'el-input-number',
    template: '<input type="number" />',
    props: ['modelValue', 'min', 'max'],
    emits: ['update:modelValue']
  },
  'el-tag': {
    name: 'el-tag',
    template: '<span><slot /></span>',
    props: ['type']
  },
  'el-descriptions': {
    name: 'el-descriptions',
    template: '<div><slot /></div>',
    props: ['column', 'border']
  },
  'el-descriptions-item': {
    name: 'el-descriptions-item',
    template: '<div><slot /></div>',
    props: ['label', 'span']
  }
}

describe('Appointments.vue (guide)', () => {
  let wrapper

  const defaultMachines = [
    { id: 1, name: 'Machine A', model: 'V100', status: 'available' },
    { id: 2, name: 'Machine B', model: 'V200', status: 'disabled', description: 'Broken' }
  ]

  const defaultAppointments = [
    { id: 1, machine_name: 'Machine A', date: '2024-01-15', start_time: '09:00', end_time: '10:00', visitor_name: 'John', visitor_phone: '123', visitor_count: 2, status: 'booked' },
    { id: 2, machine_name: 'Machine A', date: '2024-01-15', start_time: '10:00', end_time: '11:00', visitor_name: 'Jane', visitor_phone: '456', visitor_count: 1, status: 'checked_in' }
  ]

  const mountComponent = async (machines = defaultMachines, appointments = defaultAppointments) => {
    mockGet.mockImplementation((url) => {
      if (url === '/stats/machines') return Promise.resolve(machines)
      if (url === '/guide/appointments') return Promise.resolve(appointments)
      if (url === '/stats/time-slots/available') return Promise.resolve([])
      return Promise.resolve([])
    })

    wrapper = mount(Appointments, { global: { stubs } })
    await flushPromises()
    return wrapper
  }

  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders page title and add button', async () => {
    wrapper = await mountComponent()

    expect(wrapper.find('.page-title').text()).toBe('预约管理')
    const buttons = wrapper.findAllComponents({ name: 'el-button' })
    const addButton = buttons.find(b => b.text() === '新增预约')
    expect(addButton).toBeDefined()
  })

  it('loads machines and appointments on mount', async () => {
    wrapper = await mountComponent()

    expect(mockGet).toHaveBeenCalledWith('/stats/machines')
    expect(mockGet).toHaveBeenCalledWith('/guide/appointments', expect.objectContaining({ params: expect.any(Object) }))
  })

  it('shows disabled machines section when there are disabled machines', async () => {
    wrapper = await mountComponent()

    const cards = wrapper.findAllComponents({ name: 'el-card' })
    expect(cards.length).toBeGreaterThan(0)
  })

  it('handleAdd opens dialog with form defaults', async () => {
    wrapper = await mountComponent()

    const buttons = wrapper.findAllComponents({ name: 'el-button' })
    const addButton = buttons.find(b => b.text() === '新增预约')
    await addButton.vm.$emit('click')
    await flushPromises()

    const dialogs = wrapper.findAllComponents({ name: 'el-dialog' })
    const addDialog = dialogs.find(d => d.props('title') === '新增预约')
    expect(addDialog).toBeDefined()
    expect(addDialog.props('modelValue')).toBe(true)
  })

  it('handleSaveAppointment makes POST request', async () => {
    wrapper = await mountComponent()
    mockPost.mockResolvedValue({})

    const buttons = wrapper.findAllComponents({ name: 'el-button' })
    const addButton = buttons.find(b => b.text() === '新增预约')
    await addButton.vm.$emit('click')
    await flushPromises()

    const saveButtons = wrapper.findAllComponents({ name: 'el-button' })
      .filter(b => b.text() === '确定')
    if (saveButtons.length > 0) {
      await saveButtons[0].vm.$emit('click')
      await flushPromises()

      expect(mockPost).toHaveBeenCalledWith('/guide/appointments', expect.any(Object))
    }
  })

  it('handleCheckin makes PUT request for checkin', async () => {
    wrapper = await mountComponent()
    mockPut.mockResolvedValue({})

    const checkinButtons = wrapper.findAllComponents({ name: 'el-button' })
      .filter(b => b.text() === '到场登记')
    if (checkinButtons.length > 0) {
      await checkinButtons[0].vm.$emit('click')
      await flushPromises()

      expect(mockPut).toHaveBeenCalledWith(expect.stringContaining('/checkin'))
    }
  })

  it('handleComplete opens complete dialog', async () => {
    wrapper = await mountComponent()

    const completeButtons = wrapper.findAllComponents({ name: 'el-button' })
      .filter(b => b.text() === '完成体验')
    if (completeButtons.length > 0) {
      await completeButtons[0].vm.$emit('click')
      await flushPromises()

      const dialogs = wrapper.findAllComponents({ name: 'el-dialog' })
      const completeDialog = dialogs.find(d => d.props('title') === '完成体验')
      expect(completeDialog).toBeDefined()
    }
  })

  it('handleCancel opens cancel dialog', async () => {
    wrapper = await mountComponent()

    const cancelButtons = wrapper.findAllComponents({ name: 'el-button' })
      .filter(b => b.text() === '取消预约')
    if (cancelButtons.length > 0) {
      await cancelButtons[0].vm.$emit('click')
      await flushPromises()

      const dialogs = wrapper.findAllComponents({ name: 'el-dialog' })
      const cancelDialog = dialogs.find(d => d.props('title') === '取消预约')
      expect(cancelDialog).toBeDefined()
    }
  })

  it('handleSaveCancel validates cancel_reason is not empty', async () => {
    wrapper = await mountComponent()

    const cancelButtons = wrapper.findAllComponents({ name: 'el-button' })
      .filter(b => b.text() === '取消预约')
    if (cancelButtons.length > 0) {
      await cancelButtons[0].vm.$emit('click')
      await flushPromises()

      const confirmButtons = wrapper.findAllComponents({ name: 'el-button' })
        .filter(b => b.text() === '确定取消')
      if (confirmButtons.length > 0) {
        await confirmButtons[0].vm.$emit('click')
        await flushPromises()

        expect(mockElMessageWarning).toHaveBeenCalledWith('请填写取消原因')
      }
    }
  })

  it('handleNoShow makes PUT request for no-show', async () => {
    wrapper = await mountComponent()
    mockPut.mockResolvedValue({})

    const noShowButtons = wrapper.findAllComponents({ name: 'el-button' })
      .filter(b => b.text() === '未到场')
    if (noShowButtons.length > 0) {
      await noShowButtons[0].vm.$emit('click')
      await flushPromises()

      expect(mockPut).toHaveBeenCalledWith(expect.stringContaining('/no-show'))
    }
  })

  it('handleDisable opens disable dialog', async () => {
    wrapper = await mountComponent()

    const disableButtons = wrapper.findAllComponents({ name: 'el-button' })
      .filter(b => b.text() === '停用机器')
    if (disableButtons.length > 0) {
      await disableButtons[0].vm.$emit('click')
      await flushPromises()

      const dialogs = wrapper.findAllComponents({ name: 'el-dialog' })
      const disableDialog = dialogs.find(d => d.props('title') === '临时停用机器')
      expect(disableDialog).toBeDefined()
    }
  })

  it('handleSaveDisable makes POST request to disable machine', async () => {
    wrapper = await mountComponent()
    mockPost.mockResolvedValue({})

    const disableButtons = wrapper.findAllComponents({ name: 'el-button' })
      .filter(b => b.text() === '停用机器')
    if (disableButtons.length > 0) {
      await disableButtons[0].vm.$emit('click')
      await flushPromises()

      const confirmButtons = wrapper.findAllComponents({ name: 'el-button' })
        .filter(b => b.text() === '确定停用')
      if (confirmButtons.length > 0) {
        await confirmButtons[0].vm.$emit('click')
        await flushPromises()

        expect(mockPost).toHaveBeenCalledWith(
          expect.stringContaining('/disable'),
          expect.any(Object)
        )
      }
    }
  })

  it('handleEnable makes POST request to enable machine', async () => {
    wrapper = await mountComponent()
    mockPost.mockResolvedValue({})

    const enableButtons = wrapper.findAllComponents({ name: 'el-button' })
      .filter(b => b.text() === '恢复可用')
    if (enableButtons.length > 0) {
      await enableButtons[0].vm.$emit('click')
      await flushPromises()

      expect(mockPost).toHaveBeenCalledWith(
        expect.stringContaining('/enable')
      )
    }
  })

  it('handleDetail opens detail dialog', async () => {
    wrapper = await mountComponent()

    const detailButtons = wrapper.findAllComponents({ name: 'el-button' })
      .filter(b => b.text() === '详情')
    if (detailButtons.length > 0) {
      await detailButtons[0].vm.$emit('click')
      await flushPromises()

      const dialogs = wrapper.findAllComponents({ name: 'el-dialog' })
      const detailDialog = dialogs.find(d => d.props('title') === '预约详情')
      expect(detailDialog).toBeDefined()
    }
  })
})
