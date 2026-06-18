import { describe, it, expect, beforeEach, vi } from 'vitest'
import { defineComponent } from 'vue'
import { mount } from '@vue/test-utils'
import { createRouter, createWebHistory } from 'vue-router'
import Layout from '../../views/Layout.vue'

vi.mock('element-plus', () => ({
  ElMessage: {
    success: vi.fn(),
    error: vi.fn(),
    warning: vi.fn()
  }
}))

const ElContainer = defineComponent({
  template: '<div class="layout-container"><slot></slot></div>'
})

const ElAside = defineComponent({
  template: '<aside><slot></slot></aside>'
})

const ElHeader = defineComponent({
  template: '<header><slot></slot></header>'
})

const ElMain = defineComponent({
  template: '<main><slot></slot></main>'
})

const ElMenu = defineComponent({
  props: ['defaultActive'],
  template: '<nav class="el-menu"><slot></slot></nav>'
})

const ElMenuItem = defineComponent({
  props: ['index'],
  template: '<span class="menu-item"><slot></slot></span>'
})

const ElSubMenu = defineComponent({
  props: ['index'],
  template: '<div class="sub-menu"><slot name="title"></slot><slot></slot></div>'
})

const ElButton = defineComponent({
  props: ['type'],
  template: '<button><slot></slot></button>'
})

const ElIcon = defineComponent({
  template: '<span class="el-icon"><slot></slot></span>'
})

vi.mock('@element-plus/icons-vue', () => ({
  DataAnalysis: { template: '<span>DA</span>' },
  Setting: { template: '<span>S</span>' },
  User: { template: '<span>U</span>' },
  Tools: { template: '<span>T</span>' }
}))

describe('Layout.vue', () => {
  let wrapper
  let router

  const setupTest = async (userRole = 'admin') => {
    const testUser = {
      id: 1,
      username: 'testuser',
      role: userRole,
      name: userRole === 'admin' ? '管理员' : userRole === 'guide' ? '讲解员' : '修护员'
    }
    localStorage.setItem('user', JSON.stringify(testUser))
    localStorage.setItem('token', 'test-token')

    const routes = [
      {
        path: '/',
        component: Layout,
        redirect: '/dashboard',
        children: [
          { path: 'dashboard', name: 'Dashboard', component: { template: '<div>Dashboard</div>' }, meta: { title: '数据概览' } },
          { path: 'admin/machines', name: 'AdminMachines', component: { template: '<div>Machines</div>' }, meta: { title: '机器管理' } },
          { path: 'guide/appointments', name: 'GuideAppointments', component: { template: '<div>Appointments</div>' }, meta: { title: '预约管理' } },
          { path: 'repair/maintenance', name: 'RepairMaintenance', component: { template: '<div>Maintenance</div>' }, meta: { title: '维护记录' } },
          { path: 'login', name: 'Login', component: { template: '<div>Login</div>' } }
        ]
      }
    ]

    router = createRouter({
      history: createWebHistory(),
      routes
    })

    wrapper = mount(Layout, {
      global: {
        plugins: [router],
        stubs: {
          ElContainer,
          ElAside,
          ElHeader,
          ElMain,
          ElMenu,
          ElMenuItem,
          ElSubMenu,
          ElButton,
          ElIcon
        }
      }
    })

    await router.push('/dashboard')
  }

  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
  })

  describe('Component Rendering', () => {
    it('should render layout structure', async () => {
      await setupTest('admin')
      expect(wrapper.find('.layout-container').exists()).toBe(true)
    })

    it('should display platform title', async () => {
      await setupTest('admin')
      expect(wrapper.text()).toContain('留声机平台')
    })

    it('should display user info', async () => {
      await setupTest('admin')
      expect(wrapper.text()).toContain('管理员')
    })

    it('should display logout button', async () => {
      await setupTest('admin')
      expect(wrapper.text()).toContain('退出登录')
    })
  })

  describe('User Information', () => {
    it('should get user from localStorage', async () => {
      await setupTest('admin')
      expect(wrapper.vm.user.username).toBe('testuser')
      expect(wrapper.vm.user.role).toBe('admin')
    })

    it('should handle empty user object', async () => {
      localStorage.removeItem('user')
      await setupTest()
      expect(wrapper.vm.user).toBeDefined()
    })
  })

  describe('Role Display', () => {
    it('should display 管理员 for admin role', async () => {
      await setupTest('admin')
      expect(wrapper.vm.roleText).toBe('管理员')
    })

    it('should display 讲解员 for guide role', async () => {
      await setupTest('guide')
      expect(wrapper.vm.roleText).toBe('讲解员')
    })

    it('should display 修护员 for repair role', async () => {
      await setupTest('repair')
      expect(wrapper.vm.roleText).toBe('修护员')
    })

    it('should display raw role for unknown role', async () => {
      localStorage.setItem('user', JSON.stringify({ role: 'unknown', name: 'Unknown' }))
      localStorage.setItem('token', 'test-token')

      router = createRouter({
        history: createWebHistory(),
        routes: [{ path: '/', component: Layout, children: [{ path: '', component: { template: '<div></div>' } }] }]
      })

      wrapper = mount(Layout, {
        global: {
          plugins: [router],
          stubs: {
            ElContainer,
            ElAside,
            ElHeader,
            ElMain,
            ElMenu,
            ElMenuItem,
            ElSubMenu,
            ElButton,
            ElIcon
          }
        }
      })

      expect(wrapper.vm.roleText).toBe('unknown')
    })
  })

  describe('Menu Visibility by Role', () => {
    it('should show all menus for admin role', async () => {
      await setupTest('admin')
      const text = wrapper.text()
      expect(text).toContain('管理员功能')
      expect(text).toContain('机器管理')
      expect(text).toContain('讲解员功能')
      expect(text).toContain('预约管理')
      expect(text).toContain('修护人员功能')
      expect(text).toContain('维护记录')
    })

    it('should show only guide menus for guide role', async () => {
      await setupTest('guide')
      const text = wrapper.text()
      expect(text).toContain('讲解员功能')
      expect(text).toContain('预约管理')
      expect(text).not.toContain('管理员功能')
      expect(text).not.toContain('机器管理')
      expect(text).not.toContain('修护人员功能')
      expect(text).not.toContain('维护记录')
    })

    it('should show only repair menus for repair role', async () => {
      await setupTest('repair')
      const text = wrapper.text()
      expect(text).toContain('修护人员功能')
      expect(text).toContain('维护记录')
      expect(text).not.toContain('管理员功能')
      expect(text).not.toContain('机器管理')
      expect(text).not.toContain('讲解员功能')
      expect(text).not.toContain('预约管理')
    })
  })

  describe('Page Title', () => {
    it('should display page title from route meta', async () => {
      await setupTest('admin')
      await router.push('/admin/machines')
      expect(wrapper.vm.pageTitle).toBe('机器管理')
    })

    it('should use default title when no meta title', async () => {
      const routes = [{
        path: '/',
        component: Layout,
        children: [{ path: '', component: { template: '<div></div>' } }]
      }]

      router = createRouter({
        history: createWebHistory(),
        routes
      })

      localStorage.setItem('user', JSON.stringify({ role: 'admin', name: 'Admin' }))
      localStorage.setItem('token', 'test-token')

      wrapper = mount(Layout, {
        global: {
          plugins: [router],
          stubs: {
            ElContainer,
            ElAside,
            ElHeader,
            ElMain,
            ElMenu,
            ElMenuItem,
            ElSubMenu,
            ElButton,
            ElIcon
          }
        }
      })

      await router.push('/')
      expect(wrapper.vm.pageTitle).toBeDefined()
    })
  })

  describe('Logout Functionality', () => {
    it('should remove token from localStorage on logout', async () => {
      await setupTest('admin')
      localStorage.setItem('token', 'test-token')
      localStorage.setItem('user', JSON.stringify({ role: 'admin' }))

      wrapper.vm.handleLogout()
      expect(localStorage.getItem('token')).toBeNull()
    })

    it('should remove user from localStorage on logout', async () => {
      await setupTest('admin')
      localStorage.setItem('token', 'test-token')
      localStorage.setItem('user', JSON.stringify({ role: 'admin' }))

      wrapper.vm.handleLogout()
      expect(localStorage.getItem('user')).toBeNull()
    })

    it('should call router push to login on logout', async () => {
      await setupTest('admin')
      const pushSpy = vi.spyOn(router, 'push')
      wrapper.vm.handleLogout()
      expect(pushSpy).toHaveBeenCalledWith('/login')
    })
  })

  describe('Active Menu', () => {
    it('should have correct active menu based on route path', async () => {
      await setupTest('admin')
      await router.push('/dashboard')
      expect(wrapper.vm.activeMenu).toBe('/dashboard')
    })
  })
})
