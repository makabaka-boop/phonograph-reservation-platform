import { createRouter, createWebHistory } from 'vue-router'
import { ElMessage } from 'element-plus'

const routes = [
  {
    path: '/login',
    name: 'Login',
    component: () => import('../views/Login.vue')
  },
  {
    path: '/',
    name: 'Layout',
    component: () => import('../views/Layout.vue'),
    redirect: '/dashboard',
    children: [
      {
        path: 'dashboard',
        name: 'Dashboard',
        component: () => import('../views/Dashboard.vue'),
        meta: { title: '数据概览' }
      },
      {
        path: 'admin/machines',
        name: 'AdminMachines',
        component: () => import('../views/admin/Machines.vue'),
        meta: { title: '机器管理', roles: ['admin'] }
      },
      {
        path: 'admin/time-slots',
        name: 'AdminTimeSlots',
        component: () => import('../views/admin/TimeSlots.vue'),
        meta: { title: '时段管理', roles: ['admin'] }
      },
      {
        path: 'admin/rules',
        name: 'AdminRules',
        component: () => import('../views/admin/Rules.vue'),
        meta: { title: '预约规则', roles: ['admin'] }
      },
      {
        path: 'guide/appointments',
        name: 'GuideAppointments',
        component: () => import('../views/guide/Appointments.vue'),
        meta: { title: '预约管理', roles: ['admin', 'guide'] }
      },
      {
        path: 'guide/feedback',
        name: 'GuideFeedback',
        component: () => import('../views/guide/Feedback.vue'),
        meta: { title: '观众反馈', roles: ['admin', 'guide'] }
      },
      {
        path: 'repair/maintenance',
        name: 'RepairMaintenance',
        component: () => import('../views/repair/Maintenance.vue'),
        meta: { title: '维护记录', roles: ['admin', 'repair'] }
      },
      {
        path: 'repair/records',
        name: 'RepairRecords',
        component: () => import('../views/repair/Records.vue'),
        meta: { title: '试转记录', roles: ['admin', 'repair'] }
      }
    ]
  }
]

const router = createRouter({
  history: createWebHistory(),
  routes
})

router.beforeEach((to, from, next) => {
  const token = localStorage.getItem('token')
  const user = JSON.parse(localStorage.getItem('user') || '{}')

  if (to.path === '/login') {
    if (token) {
      next('/')
    } else {
      next()
    }
  } else {
    if (!token) {
      next('/login')
    } else {
      if (to.meta.roles && !to.meta.roles.includes(user.role)) {
        ElMessage.error('权限不足')
        next('/')
      } else {
        next()
      }
    }
  }
})

export default router
