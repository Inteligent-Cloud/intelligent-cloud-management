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
                    echo "Checking project files..."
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
    }

    post {
        success {
            echo 'CI Pipeline completed successfully.'
        }
        failure {
            echo 'CI Pipeline failed. Check the console output.'
        }
    }
}
