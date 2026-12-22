pipeline {
    agent any

    options {
        timestamps()
        disableConcurrentBuilds()
    }

    stages {
        stage('Validate Source') {
            steps {
                sh '''
                    test -f app.py
                    test -f wsgi.py
                    test -f Dockerfile
                    test -f compose.yaml
                    echo "Source validation successful"
                '''
            }
        }

        stage('Build Docker Image') {
            steps {
                sh '''
                    docker build -t ic-management:${BUILD_NUMBER} .
                '''
            }
        }

        stage('Deploy Application') {
            steps {
                sh '''
                    tar --exclude=.git -cf - . | tar -xf - -C /opt/ic-management/app

                    docker compose \
                      --project-name ic-management \
                      --env-file /opt/ic-management/.env \
                      -f /opt/ic-management/app/compose.yaml \
                      up -d --build

                    docker compose \
                      --project-name ic-management \
                      --env-file /opt/ic-management/.env \
                      -f /opt/ic-management/app/compose.yaml \
                      ps
                '''
            }
        }
    }

    post {
        success {
            echo 'CI/CD Pipeline completed successfully.'
        }
        failure {
            echo 'Pipeline failed. Check the console output.'
        }
    }
}
