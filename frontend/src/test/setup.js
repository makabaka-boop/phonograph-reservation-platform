import { vi, beforeEach } from 'vitest'
import { config } from '@vue/test-utils'

let localStorageStore = {}

const localStorageMock = {
  getItem: vi.fn((key) => localStorageStore[key] ?? null),
  setItem: vi.fn((key, value) => {
    localStorageStore[key] = String(value)
  }),
  removeItem: vi.fn((key) => {
    delete localStorageStore[key]
  }),
  clear: vi.fn(() => {
    localStorageStore = {}
  })
}

Object.defineProperty(global, 'localStorage', {
  value: localStorageMock,
  writable: true
})

beforeEach(() => {
  localStorageStore = {}
  vi.clearAllMocks()
})

config.global.stubs = {
  'el-form': {
    template: '<div class="el-form"><slot></slot></div>',
    methods: {
      validate: vi.fn().mockResolvedValue(true)
    }
  },
  'el-form-item': { template: '<div class="el-form-item"><slot></slot></div>' },
  'el-input': {
    template: '<input class="el-input" :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" @keyup.enter="$emit(\'keyup.enter\')" />',
    props: ['modelValue', 'type', 'placeholder'],
    emits: ['update:modelValue', 'keyup.enter']
  },
  'el-button': {
    template: '<button class="el-button" :disabled="disabled || loading" @click="$emit(\'click\')"><slot></slot></button>',
    props: ['disabled', 'loading', 'type'],
    emits: ['click']
  },
  'el-message': { template: '<div class="el-message"></div>' },
  'el-menu': { template: '<div class="el-menu"><slot></slot></div>' },
  'el-menu-item': { template: '<div class="el-menu-item"><slot></slot></div>' },
  'el-table': { template: '<div class="el-table"><slot></slot></div>' },
  'el-table-column': { template: '<div class="el-table-column"></div>' },
  'el-dialog': { template: '<div class="el-dialog"><slot></slot></div>' },
  'el-select': {
    template: '<select class="el-select" :value="modelValue" @change="$emit(\'update:modelValue\', $event.target.value)"><slot></slot></select>',
    props: ['modelValue'],
    emits: ['update:modelValue']
  },
  'el-option': {
    template: '<option :value="value">{{ label }}</option>',
    props: ['value', 'label']
  },
  'el-pagination': { template: '<div class="el-pagination"></div>' },
  'el-card': { template: '<div class="el-card"><slot></slot></div>' },
  'el-tag': { template: '<span class="el-tag"><slot></slot></span>' },
  'el-icon': { template: '<span class="el-icon"><slot></slot></span>' }
}
