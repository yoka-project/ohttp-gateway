import antfu from '@antfu/eslint-config'

export default antfu({
  type: 'lib',
  typescript: true,
  stylistic: false,
  formatters: false,
  ignores: [
    'dist/**',
    'platforms/**/.wrangler/**',
    'platforms/**/node_modules/**',
    'platforms/aws-lambda/template.yaml',
  ],
  rules: {
    'test/no-import-node-test': 'off',
    'unicorn/number-literal-case': 'off',
  },
})
