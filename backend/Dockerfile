# syntax=docker/dockerfile:1
FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /build
COPY pom.xml .
RUN mvn -B -q dependency:go-offline
COPY src ./src
RUN mvn -B -q package -DskipTests \
    && cp target/backend-*.jar app.jar

FROM eclipse-temurin:21-jre
RUN groupadd --system lotegrid && useradd --system --gid lotegrid --home-dir /app lotegrid \
    && mkdir -p /app && chown -R lotegrid:lotegrid /app
WORKDIR /app
COPY --from=build --chown=lotegrid:lotegrid /build/app.jar app.jar
USER lotegrid
EXPOSE 8080
ENTRYPOINT ["java", "-XX:+UseContainerSupport", "-XX:MaxRAMPercentage=75.0", "-jar", "app.jar"]
