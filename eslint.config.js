import js from '@eslint/js'
import globals from 'globals'
export default [
  {
    files: ['server/**/*.js'],
    ...js.configs.recommended,
    languageOptions: { globals: globals.node },
  },
]
