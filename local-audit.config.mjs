import { defineConfig } from '@playwright/test';
export default defineConfig({testDir:'./tests/e2e',timeout:45000,expect:{timeout:12000},reporter:[['line'],['html',{open:'never',outputFolder:'playwright-results/html-report'}]],use:{browserName:'chromium',launchOptions:{executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']}},retries:0});
