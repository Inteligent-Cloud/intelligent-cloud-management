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
                    test -f reports.py
                    test -f wsgi.py
                    test -f Dockerfile
                    test -f compose.yaml
                    test -f static/deputy-fahad.js
                    test -f static/khaled-finance.js
                    grep -q "/khaled-finance.js" app.py
                    grep -q "/api/khaled-finance-board" app.py
                    grep -q "/report-requests.js" app.py
                    python3 -m py_compile app.py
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

        stage('Validate Frontend') {
            steps {
                sh '''
                    docker run --rm \
                      -v "$WORKSPACE/static:/src:ro" \
                      node:22-alpine \
                      sh -lc "node --check /src/app.js && node --check /src/daily.js && node --check /src/employee.js && node --check /src/manager.js && node --check /src/sales-manager.js && node --check /src/cloud-manager.js && node --check /src/deputy-fahad.js && node --check /src/khaled-finance.js && node --check /src/report-requests.js"
                '''
            }
        }

        stage('Run API Tests') {
            steps {
                sh '''
                    docker run --rm \
                      -v "$WORKSPACE/tests:/app/tests:ro" \
                      ic-management:${BUILD_NUMBER} \
                      python -m unittest discover -s tests -v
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
