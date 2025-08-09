module.exports = {
  env: {
    node: true,
    es2021: true,
    jest: true
  },
  extends: [
    'eslint:recommended'
  ],
  parserOptions: {
    ecmaVersion: 'latest',
    sourceType: 'commonjs'
  },
  rules: {
    // Error prevention
    'no-unused-vars': ['warn', { 
      argsIgnorePattern: '^_',
      varsIgnorePattern: '^_'
    }],
    'no-console': 'off',
    'no-debugger': 'error',
    'no-alert': 'error',
    
    // Code style
    'semi': ['error', 'always'],
    'quotes': ['error', 'single', { 
      allowTemplateLiterals: true,
      avoidEscape: true
    }],
    'comma-dangle': ['error', 'never'],
    'indent': ['error', 2, { 
      SwitchCase: 1 
    }],
    'linebreak-style': ['error', 'unix'],
    
    // Best practices
    'eqeqeq': ['error', 'always'],
    'curly': ['error', 'all'],
    'no-eval': 'error',
    'no-implied-eval': 'error',
    'no-new-func': 'error',
    'no-script-url': 'error',
    'no-self-compare': 'error',
    'no-sequences': 'error',
    'no-throw-literal': 'error',
    'no-unused-expressions': 'error',
    'no-useless-call': 'error',
    'no-useless-concat': 'error',
    'radix': 'error',
    'wrap-iife': ['error', 'inside'],
    
    // Node.js specific
    'no-process-exit': 'error',
    'no-sync': 'warn',
    
    // Performance
    'no-loop-func': 'error',
    'no-caller': 'error',
    
    // Security
    'no-new-require': 'error',
    'no-path-concat': 'error'
  },
  overrides: [
    {
      files: ['tests/**/*.js', '**/*.test.js', '**/*.spec.js'],
      env: {
        jest: true
      },
      rules: {
        'no-unused-expressions': 'off'
      }
    },
    {
      files: ['scripts/**/*.js'],
      rules: {
        'no-process-exit': 'off',
        'no-console': 'off'
      }
    }
  ],
  ignorePatterns: [
    'node_modules/',
    'coverage/',
    'dist/',
    'build/',
    '*.min.js',
    'docs/',
    '.github/'
  ]
};