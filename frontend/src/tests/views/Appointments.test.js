import { describe, it, expect, beforeEach, vi } from 'vitest'
import { shallowMount } from '@vue/test-utils'
import Appointments from '../../views/guide/Appointments.vue'

vi.mock('../../utils/request', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn()
  }
}))

vi.mock('element-plus', () => ({
  ElMessage: {
    success: vi.fn(),
    error: vi.fn(),
    warning: vi.fn()
  }
}))

describe('Appointments.vue', () => {
  let wrapper
  let request
  let ElMessage

  const mockMachines = [
    { id: 1, name: '机器1', model: 'Model A', status: 'available' },
    { id: 2, name: '机器2', model: 'Model B', status: 'disabled' }
  ]

  const mockAppointments = [
    {
      id: 1,
      machine_id: 1,
      machine_name: '机器1',
      date: '2025-01-15',
      start_time: '09:00',
      end_time: '10:00',
      visitor_name: '张三',
      visitor_phone: '13800138000',
      visitor_count: 2,
      status: 'booked',
      guide_name: '讲解员A'
    },
    {
      id: 2,
      machine_id: 1,
      machine_name: '机器1',
      date: '2025-01-15',
      start_time: '10:00',
      end_time: '11:00',
      visitor_name: '李四',
      visitor_phone: '13900139000',
      visitor_count: 1,
      status: 'checked_in',
      guide_name: '讲解员A'
    }
  ]

  const setupTest = async () => {
    request = (await import('../../utils/request')).default
    ElMessage = (await import('element-plus')).ElMessage

    request.get.mockImplementation((url) => {
      if (url === '/stats/machines') return Promise.resolve(mockMachines)
      if (url === '/guide/appointments') return Promise.resolve(mockAppointments)
      return Promise.resolve([])
    })

    wrapper = shallowMount(Appointments, {
      global: {
        stubs: {
          ElTableColumn: { template: '<td></td>' },
          ElDescriptionsItem: { template: '<div></div>' }
        }
      }
    })

    await new Promise(resolve => setTimeout(resolve, 0))
  }

  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
  })

  describe('Component Initialization', () => {
    it('should initialize with default values', async () => {
      await setupTest()
      expect(wrapper.vm.appointments).toEqual(mockAppointments)
      expect(wrapper.vm.machines).toEqual(mockMachines)
    })

    it('should have correct status text mapping', async () => {
      await setupTest()
      expect(wrapper.vm.statusText.booked).toBe('已预约')
      expect(wrapper.vm.statusText.checked_in).toBe('已到场')
      expect(wrapper.vm.statusText.completed).toBe('已完成')
      expect(wrapper.vm.statusText.cancelled).toBe('已取消')
      expect(wrapper.vm.statusText.no_show).toBe('未到场')
    })

    it('should have correct status type mapping', async () => {
      await setupTest()
      expect(wrapper.vm.getStatusType('booked')).toBe('warning')
      expect(wrapper.vm.getStatusType('checked_in')).toBe('primary')
      expect(wrapper.vm.getStatusType('completed')).toBe('success')
      expect(wrapper.vm.getStatusType('cancelled')).toBe('info')
      expect(wrapper.vm.getStatusType('no_show')).toBe('danger')
      expect(wrapper.vm.getStatusType('unknown')).toBe('info')
    })
  })

  describe('Appointment List', () => {
    it('should load appointments on mount', async () => {
      await setupTest()
      expect(request.get).toHaveBeenCalledWith('/guide/appointments', expect.any(Object))
    })

    it('should load machines on mount', async () => {
      await setupTest()
      expect(request.get).toHaveBeenCalledWith('/stats/machines')
    })

    it('should filter disabled machines', async () => {
      await setupTest()
      expect(wrapper.vm.disabledMachines.length).toBe(1)
      expect(wrapper.vm.disabledMachines[0].name).toBe('机器2')
    })
  })

  describe('Add Appointment', () => {
    it('should open add dialog when clicking add button', async () => {
      await setupTest()
      expect(wrapper.vm.addDialogVisible).toBe(false)
      wrapper.vm.handleAdd()
      expect(wrapper.vm.addDialogVisible).toBe(true)
    })

    it('should reset form when adding new appointment', async () => {
      await setupTest()
      wrapper.vm.handleAdd()
      expect(wrapper.vm.appointmentForm.visitor_count).toBe(1)
      expect(wrapper.vm.appointmentForm.visitor_name).toBe('')
    })

    it('should create appointment successfully', async () => {
      await setupTest()
      request.post.mockResolvedValue({ id: 3 })

      wrapper.vm.appointmentForm = {
        machine_id: 1,
        date: '2025-01-16',
        time_slot_id: 1,
        visitor_name: '王五',
        visitor_phone: '13700137000',
        visitor_count: 3
      }

      await wrapper.vm.handleSaveAppointment()

      expect(request.post).toHaveBeenCalledWith('/guide/appointments', wrapper.vm.appointmentForm)
      expect(ElMessage.success).toHaveBeenCalledWith('预约成功')
      expect(wrapper.vm.addDialogVisible).toBe(false)
    })
  })

  describe('Check-in', () => {
    it('should check in appointment successfully', async () => {
      await setupTest()
      request.put.mockResolvedValue({})

      const appointment = mockAppointments[0]
      await wrapper.vm.handleCheckin(appointment)

      expect(request.put).toHaveBeenCalledWith(`/guide/appointments/${appointment.id}/checkin`)
      expect(ElMessage.success).toHaveBeenCalledWith('到场登记成功')
    })
  })

  describe('Complete Appointment', () => {
    it('should open complete dialog', async () => {
      await setupTest()
      const appointment = mockAppointments[1]
      wrapper.vm.handleComplete(appointment)

      expect(wrapper.vm.completeDialogVisible).toBe(true)
      expect(wrapper.vm.currentAppointment).toEqual(appointment)
    })

    it('should complete appointment with audio clip', async () => {
      await setupTest()
      request.put.mockResolvedValue({})

      const appointment = mockAppointments[1]
      wrapper.vm.handleComplete(appointment)
      wrapper.vm.completeForm.audio_clip = '测试音频片段'

      await wrapper.vm.handleSaveComplete()

      expect(request.put).toHaveBeenCalledWith(
        `/guide/appointments/${appointment.id}/complete`,
        { audio_clip: '测试音频片段' }
      )
      expect(ElMessage.success).toHaveBeenCalledWith('体验完成')
    })
  })

  describe('Cancel Appointment', () => {
    it('should open cancel dialog', async () => {
      await setupTest()
      const appointment = mockAppointments[0]
      wrapper.vm.handleCancel(appointment)

      expect(wrapper.vm.cancelDialogVisible).toBe(true)
      expect(wrapper.vm.currentAppointment).toEqual(appointment)
    })

    it('should warn if cancel reason is empty', async () => {
      await setupTest()
      const appointment = mockAppointments[0]
      wrapper.vm.handleCancel(appointment)
      wrapper.vm.cancelForm.cancel_reason = ''

      await wrapper.vm.handleSaveCancel()

      expect(ElMessage.warning).toHaveBeenCalledWith('请填写取消原因')
      expect(request.put).not.toHaveBeenCalled()
    })

    it('should cancel appointment with reason', async () => {
      await setupTest()
      request.put.mockResolvedValue({})

      const appointment = mockAppointments[0]
      wrapper.vm.handleCancel(appointment)
      wrapper.vm.cancelForm.cancel_reason = '访客临时有事'

      await wrapper.vm.handleSaveCancel()

      expect(request.put).toHaveBeenCalledWith(
        `/guide/appointments/${appointment.id}/cancel`,
        { cancel_reason: '访客临时有事' }
      )
      expect(ElMessage.success).toHaveBeenCalledWith('预约已取消')
    })
  })

  describe('Machine Disable/Enable', () => {
    it('should open disable dialog', async () => {
      await setupTest()
      const appointment = mockAppointments[0]
      wrapper.vm.handleDisable(appointment)

      expect(wrapper.vm.disableDialogVisible).toBe(true)
      expect(wrapper.vm.currentAppointment).toEqual(appointment)
    })

    it('should disable machine successfully', async () => {
      await setupTest()
      request.post.mockResolvedValue({})

      const appointment = mockAppointments[0]
      wrapper.vm.handleDisable(appointment)
      wrapper.vm.disableForm.reason = '设备故障'

      await wrapper.vm.handleSaveDisable()

      expect(request.post).toHaveBeenCalledWith(
        `/guide/machines/${appointment.machine_id}/disable`,
        { reason: '设备故障' }
      )
      expect(ElMessage.success).toHaveBeenCalledWith('机器已停用')
    })

    it('should enable machine successfully', async () => {
      await setupTest()
      request.post.mockResolvedValue({})

      const machine = mockMachines[1]
      await wrapper.vm.handleEnable(machine)

      expect(request.post).toHaveBeenCalledWith(`/guide/machines/${machine.id}/enable`)
      expect(ElMessage.success).toHaveBeenCalledWith('机器已恢复可用')
    })
  })

  describe('Detail View', () => {
    it('should open detail dialog', async () => {
      await setupTest()
      const appointment = mockAppointments[0]
      wrapper.vm.handleDetail(appointment)

      expect(wrapper.vm.detailDialogVisible).toBe(true)
      expect(wrapper.vm.currentAppointment).toEqual(appointment)
    })
  })

  describe('No-show', () => {
    it('should mark appointment as no-show', async () => {
      await setupTest()
      request.put.mockResolvedValue({})

      const appointment = mockAppointments[0]
      await wrapper.vm.handleNoShow(appointment)

      expect(request.put).toHaveBeenCalledWith(`/guide/appointments/${appointment.id}/no-show`)
      expect(ElMessage.success).toHaveBeenCalledWith('已标记为未到场')
    })
  })

  describe('Error Handling', () => {
    it('should handle check-in API errors gracefully', async () => {
      await setupTest()
      request.put.mockRejectedValue(new Error('API Error'))

      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

      const appointment = mockAppointments[0]
      await wrapper.vm.handleCheckin(appointment)

      expect(consoleSpy).toHaveBeenCalled()
      consoleSpy.mockRestore()
    })
  })

  describe('Date Utility', () => {
    it('should get local date string in correct format', async () => {
      await setupTest()
      const dateStr = wrapper.vm.getLocalDateStr()
      expect(dateStr).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    })
  })
})
