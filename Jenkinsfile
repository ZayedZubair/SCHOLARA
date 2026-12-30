pipeline {
    agent any

    triggers {
        githubPush()
    }

    environment {
        DOCKERHUB_IMAGE = "${env.DOCKERHUB_USERNAME ?: 'your-dockerhub-user'}/scholara"
        IMAGE_TAG       = "${env.BUILD_NUMBER}"
        AZURE_RG        = credentials('azure-resource-group')
        AZURE_APP_NAME  = credentials('azure-webapp-name')
        AZURE_SP        = credentials('azure-service-principal')
        DOCKERHUB_CREDS = credentials('dockerhub-credentials')
    }

    stages {
        stage('Checkout Source Code') {
            steps {
                checkout scm
            }
        }

        stage('Install Dependencies') {
            steps {
                sh '''
                    set -e
                    python3 -m venv .venv
                    . .venv/bin/activate
                    pip install --upgrade pip
                    pip install -r requirements.txt
                    npm ci || npm install
                '''
            }
        }

        stage('Run Automated Tests') {
            steps {
                sh '''
                    set -e
                    . .venv/bin/activate
                    pytest -v tests/
                '''
            }
        }

        stage('Build Frontend') {
            steps {
                sh 'npm run lint && npm run build'
            }
        }

        stage('Build Docker Image') {
            steps {
                sh '''
                    set -e
                    docker build -t "${DOCKERHUB_IMAGE}:${IMAGE_TAG}" -t "${DOCKERHUB_IMAGE}:latest" .
                '''
            }
        }

        stage('Push Docker Image to Docker Hub') {
            steps {
                sh '''
                    set -e
                    echo "$DOCKERHUB_CREDS_PSW" | docker login -u "$DOCKERHUB_CREDS_USR" --password-stdin
                    docker push "${DOCKERHUB_IMAGE}:${IMAGE_TAG}"
                    docker push "${DOCKERHUB_IMAGE}:latest"
                    docker logout
                '''
            }
        }

        stage('Deploy to Microsoft Azure') {
            steps {
                sh '''
                    set -e
                    az login --service-principal -u "$AZURE_SP_USR" -p "$AZURE_SP_PSW" --tenant "$AZURE_TENANT_ID"
                    az webapp config container set \
                      --name "$AZURE_APP_NAME" \
                      --resource-group "$AZURE_RG" \
                      --container-image-name "${DOCKERHUB_IMAGE}:${IMAGE_TAG}" \
                      --container-registry-url "https://index.docker.io"
                    az webapp restart --name "$AZURE_APP_NAME" --resource-group "$AZURE_RG"
                '''
            }
        }

        stage('Verify Health Endpoint') {
            steps {
                sh '''
                    APP_URL="https://${AZURE_APP_NAME}.azurewebsites.net/api/health"
                    for i in $(seq 1 12); do
                      if curl -fsS "$APP_URL"; then
                        echo "SCHOLARA deployment verified!"
                        exit 0
                      fi
                      sleep 10
                    done
                    echo "Health verification failed."
                    exit 1
                '''
            }
        }
    }

    post {
        failure {
            echo 'SCHOLARA pipeline failed. Inspect stage logs above, resolve the issue, and push a fix commit to trigger recovery.'
        }
        always {
            sh 'docker image prune -f || true'
        }
    }
}
