
pipeline {
    agent any

    environment {
        DOCKERHUB_IMAGE = 'zayedzubair/scholara'
        IMAGE_TAG = "${BUILD_NUMBER}"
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
