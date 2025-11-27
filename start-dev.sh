#!/bin/bash
export DATABASE_URL="mysql://root@localhost:3306/dashboard_gestaoclick"
export OAUTH_SERVER_URL="https://oauth.manus.im"
export VITE_APP_ID="dashboard-gestaoclick"
export JWT_SECRET="dashboard-gestaoclick-secret-key-dev"
export NODE_ENV="development"
export GESTAOCLICK_API_URL="https://api.beteltecnologia.com"

pnpm dev
