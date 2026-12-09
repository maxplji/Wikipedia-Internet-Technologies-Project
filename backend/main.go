package main

import (
	"log"
	"net/http"
	"os"
	"wikipedia/backend/controllers"
	"wikipedia/backend/middlewares"
	"wikipedia/backend/models"

	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
	"github.com/joho/godotenv"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
)

func ConnectDatabase() *gorm.DB {
	dsn := os.Getenv("DATABASE_URL")

	if dsn == "" {
		log.Fatal("Brak DATABASE_URL w zmiennych srodowiskowych")
	}

	db, err := gorm.Open(postgres.Open(dsn), &gorm.Config{})
	if err != nil {
		log.Fatal("Nie udalo sie polaczyc z baza danych: ", err)
	}

	return db
}

func main() {

	if err := godotenv.Load(); err != nil {
		log.Println("Nie udalo sie wczytac .env, uzywam zmiennych systemowych")
	}

	if os.Getenv("SECRET") == "" {
		log.Fatal("Brak klucza SECRET")
	}

	db := ConnectDatabase()

	err := db.AutoMigrate(
		&models.User{},
		&models.Article{},
		&models.ArticleImage{},
		&models.ArticleVersion{},
	)

	if err != nil {
		log.Fatal("Blad migracji bazy danych: ", err)
	}

	if err := os.MkdirAll("./uploads", 0755); err != nil {
		log.Fatal("Nie udalo sie utworzyc katalogu uploads: ", err)
	}

	r := gin.New()

	r.Use(
		gin.Recovery(),
		middlewares.Logger(),
	)

	frontendOrigin := os.Getenv("FRONTEND_ORIGIN")

	if frontendOrigin != "" {
		r.Use(cors.New(cors.Config{
			AllowOrigins: []string{
				frontendOrigin,
			},
			AllowMethods: []string{
				"GET",
				"POST",
				"PUT",
				"DELETE",
				"OPTIONS",
			},
			AllowHeaders: []string{
				"Content-Type",
			},
			AllowCredentials: true,
		}))
	}

	r.MaxMultipartMemory = 8 << 20

	// Udostepnianie zapisanych zdjec
	r.Static("/uploads", "./uploads")

	// Frontend i API sa dostepne pod tym samym adresem.
	r.Static("/front", "../FrontEnd")
	r.GET("/", func(c *gin.Context) {
		c.Redirect(http.StatusFound, "/front/main_page.html")
	})

	handler := controllers.DBHandler(db)

	// Logowanie i rejestracja
	r.POST("/login", handler.Login)
	r.POST("/logout", handler.Logout)
	r.POST("/register", handler.Register)
	r.GET("/me", middlewares.JWTAuth(), handler.CurrentUser)
	r.GET("/recent-changes", handler.GetRecentChanges)

	// Endpointy artykulow
	articles := r.Group("/articles")
	{

		articles.GET("", handler.GetArticles)
		articles.GET("/random", handler.GetRandomArticle)
		articles.GET("/mine", middlewares.JWTAuth(), handler.GetMyArticles)
		articles.GET("/:id", handler.GetArticle)

		articles.GET("/:id/versions", middlewares.JWTAuth(), handler.GetArticleVersions)
		articles.GET("/:id/edit", middlewares.JWTAuth(), handler.GetArticleForEdit)
		articles.PUT("/:id", middlewares.JWTAuth(), handler.UpdateArticle)

		articles.POST(
			"",
			middlewares.JWTAuth(),
			handler.CreateArticle,
		)

		articles.POST(
			"/:id/images",
			middlewares.JWTAuth(),
			handler.UploadArticleImages,
		)

		articles.DELETE(
			"/:id",
			middlewares.JWTAuth(),
			handler.DeleteArticle,
		)
	}

	// Akceptacja artykulow przez administratora
	admin := r.Group("/admin", middlewares.JWTAuth(), handler.RequireAdmin())
	{
		admin.GET("/recent-changes", handler.GetAdminRecentChanges)
		admin.GET("/articles/pending", handler.GetPendingArticles)
		admin.GET("/articles/:id", handler.GetArticleForAdmin)
		admin.POST("/articles/:id/approve", handler.ApproveArticle)
	}

	port := os.Getenv("PORT")

	if port == "" {
		port = "3000"
	}

	log.Println("Serwer uruchamiany na porcie:", port)

	if err := r.Run(":" + port); err != nil {
		log.Fatal(err)
	}
}
