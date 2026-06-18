<template>
  <el-container class="layout-container">
    <el-aside width="220px">
      <div style="padding: 20px; text-align: center; color: #fff; font-size: 18px; font-weight: bold; border-bottom: 1px solid #1f2d3d;">
        🎵 留声机平台
      </div>
      <el-menu
        :default-active="activeMenu"
        router
        background-color="#304156"
        text-color="#bfcbd9"
        active-text-color="#409eff"
      >
        <el-menu-item index="/dashboard">
          <el-icon><DataAnalysis /></el-icon>
          <span>数据概览</span>
        </el-menu-item>
        
        <el-sub-menu index="admin" v-if="user.role === 'admin'">
          <template #title>
            <el-icon><Setting /></el-icon>
            <span>管理员功能</span>
          </template>
          <el-menu-item index="/admin/machines">机器管理</el-menu-item>
          <el-menu-item index="/admin/time-slots">时段管理</el-menu-item>
          <el-menu-item index="/admin/rules">预约规则</el-menu-item>
        </el-sub-menu>

        <el-sub-menu index="guide" v-if="['admin', 'guide'].includes(user.role)">
          <template #title>
            <el-icon><User /></el-icon>
            <span>讲解员功能</span>
          </template>
          <el-menu-item index="/guide/appointments">预约管理</el-menu-item>
          <el-menu-item index="/guide/feedback">观众反馈</el-menu-item>
        </el-sub-menu>

        <el-sub-menu index="repair" v-if="['admin', 'repair'].includes(user.role)">
          <template #title>
            <el-icon><Tools /></el-icon>
            <span>修护人员功能</span>
          </template>
          <el-menu-item index="/repair/maintenance">维护记录</el-menu-item>
          <el-menu-item index="/repair/records">试转记录</el-menu-item>
        </el-sub-menu>
      </el-menu>
    </el-aside>

    <el-container>
      <el-header style="background: #fff; display: flex; justify-content: space-between; align-items: center; padding: 0 20px; border-bottom: 1px solid #e4e7ed;">
        <div style="font-size: 18px; font-weight: 600; color: #303133;">
          {{ pageTitle }}
        </div>
        <div class="user-info">
          <span>{{ user.name }} ({{ roleText }})</span>
          <el-button type="text" @click="handleLogout">退出登录</el-button>
        </div>
      </el-header>

      <el-main class="main-content">
        <router-view />
      </el-main>
    </el-container>
  </el-container>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { DataAnalysis, Setting, User, Tools } from '@element-plus/icons-vue'

const router = useRouter()
const route = useRoute()
const user = ref(JSON.parse(localStorage.getItem('user') || '{}'))

const roleText = computed(() => {
  const roles = {
    admin: '管理员',
    guide: '讲解员',
    repair: '修护员'
  }
  return roles[user.value.role] || user.value.role
})

const activeMenu = computed(() => route.path)

const pageTitle = computed(() => route.meta.title || '留声机预约平台')

const handleLogout = () => {
  localStorage.removeItem('token')
  localStorage.removeItem('user')
  router.push('/login')
}
</script>
