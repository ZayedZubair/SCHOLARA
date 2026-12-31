
pipeline {
    agent any

    environment {
        DOCKERHUB_IMAGE = 'zayedzubair/scholara'
        IMAGE_TAG = "${BUILD_NUMBER}"
        AZURE_APP_NAME = 'scholara-zayed'
        AZURE_RESOURCE_GROUP = 'scholara-zayed_group'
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
                    npm install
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
                sh 'npm run lint'
                sh 'npm run build'
            }
        }

        stage('Build Docker Image') {
            steps {
                sh '''
                    docker build \
                      -t "${DOCKERHUB_IMAGE}:${IMAGE_TAG}" \
                      -t "${DOCKERHUB_IMAGE}:latest" .
                '''
            }
        }

        stage('Push Docker Image to Docker Hub') {
            steps {
                withCredentials([usernamePassword(
                    credentialsId: 'dockerhub-credentials',
                    usernameVariable: 'DOCKER_USER',
                    passwordVariable: 'DOCKER_TOKEN'
                )]) {
                    sh '''
                        set +x
                        echo "$DOCKER_TOKEN" | docker login \
                          -u "$DOCKER_USER" --password-stdin

                        docker push "${DOCKERHUB_IMAGE}:${IMAGE_TAG}"
                        docker push "${DOCKERHUB_IMAGE}:latest"

                        docker logout
                    '''
                }
            }
        }

        stage('Deploy to Azure') {
            steps {
                withCredentials([string(
                    credentialsId: 'azure-credentials',
                    variable: 'AZURE_CREDENTIALS'
                )]) {
                    sh '''
                        set +x

                        docker run --rm \
                          -e AZURE_CREDENTIALS \
                          mcr.microsoft.com/azure-cli:latest \
                          sh -c '
                            APP_ID=$(echo "$AZURE_CREDENTIALS" | python3 -c "import sys,json; print(json.load(sys.stdin)[\\"clientId\\"])")
                            PASSWORD=$(echo "$AZURE_CREDENTIALS" | python3 -c "import sys,json; print(json.load(sys.stdin)[\\"clientSecret\\"])")
                            TENANT=$(echo "$AZURE_CREDENTIALS" | python3 -c "import sys,json; print(json.load(sys.stdin)[\\"tenantId\\"])")

                            az login --service-principal \
                              --username "$APP_ID" \
                              --password "$PASSWORD" \
                              --tenant "$TENANT"

                            az webapp config container set \
                              --name scholara-zayed \
                              --resource-group scholara-zayed_group \
                              --docker-custom-image-name "zayedzubair/scholara:'"$IMAGE_TAG"'"

                            az webapp config appsettings set \
                              --name scholara-zayed \
                              --resource-group scholara-zayed_group \
                              --settings WEBSITES_PORT=3000

                            az logout
                          '
                    '''
                }
            }
        }

        stage('Verify Azure Deployment') {
            steps {
                sh '''
                    URL="https://scholara-zayed-f0hzeefheegrcbbf.centralindia-01.azurewebsites.net"

                    for i in $(seq 1 18); do
                        if curl -fsS --max-time 15 "$URL" -o /dev/null; then
                            echo "SCHOLARA Azure deployment verified!"
                            exit 0
                        fi

                        echo "Waiting for Azure website..."
                        sleep 10
                    done

                    echo "Azure deployment verification failed."
                    exit 1
                '''
            }
        }
    }

    post {
        success {
            echo 'SCHOLARA CI/CD pipeline completed successfully!'
        }

        failure {
            echo 'SCHOLARA pipeline failed. Check the stage logs.'
        }

        always {
            sh 'docker image prune -f || true'
        }
    }
}
