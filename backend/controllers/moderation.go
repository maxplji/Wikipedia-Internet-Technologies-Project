package controllers

import (
	"errors"
	"net/http"
	"strings"
	"time"
	"unicode/utf8"

	"wikipedia/backend/models"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

// Sprawdza w bazie, czy zalogowany użytkownik jest administratorem.
func (h *DBS) RequireAdmin() gin.HandlerFunc {
	return func(c *gin.Context) {
		var user models.User

		err := h.DB.
			Select("id", "is_admin").
			First(&user, c.GetUint64("userID")).Error

		if errors.Is(err, gorm.ErrRecordNotFound) {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{
				"error": "Uzytkownik nie istnieje",
			})
			return
		}

		if err != nil {
			c.AbortWithStatusJSON(http.StatusInternalServerError, gin.H{
				"error": "Blad bazy danych",
			})
			return
		}

		if !user.IsAdmin {
			c.AbortWithStatusJSON(http.StatusForbidden, gin.H{
				"error": "Wymagane uprawnienia administratora",
			})
			return
		}

		c.Next()
	}
}

// Administrator pobiera artykuły oczekujące na zatwierdzenie.
func (h *DBS) GetPendingArticles(c *gin.Context) {
	page, ok := getArticlePage(c)
	if !ok {
		return
	}
	articles := []models.Article{}

	err := h.DB.
		Preload("Images").
		Where("status = ?", "pending").
		Order("id ASC").
		Limit(articlePageSize + 1).
		Offset((page - 1) * articlePageSize).
		Find(&articles).Error

	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": "Nie udalo sie pobrac artykulow",
		})
		return
	}

	sendArticlePage(c, articles, page)
}

// Administrator odczytuje artykul, takze oczekujacy na akceptacje.
func (h *DBS) GetArticleForAdmin(c *gin.Context) {
	id, ok := getArticleID(c)
	if !ok {
		return
	}

	var article models.Article
	err := h.DB.First(&article, id).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		c.JSON(http.StatusNotFound, gin.H{"error": "Artykul nie istnieje"})
		return
	}
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Blad bazy danych"})
		return
	}

	c.Header("Cache-Control", "no-store")
	c.JSON(http.StatusOK, gin.H{"article": article})
}

// Administrator zatwierdza artykuł lub jego edycję.
func (h *DBS) ApproveArticle(c *gin.Context) {
	id, ok := getArticleID(c)
	if !ok {
		return
	}

	var input struct {
		UpdatedAt time.Time `json:"updated_at" binding:"required"`
	}
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Odswiez panel i sprawdz artykul przed akceptacja"})
		return
	}

	// Warunek w UPDATE nie pozwala zatwierdzic tresci zmienionej po odczycie.
	result := h.DB.
		Model(&models.Article{}).
		Where("id = ? AND status = ? AND updated_at = ?", id, "pending", input.UpdatedAt).
		Update("status", "published")

	if result.Error != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": "Nie udalo sie zatwierdzic artykulu",
		})
		return
	}

	if result.RowsAffected == 0 {
		c.JSON(http.StatusConflict, gin.H{
			"error": "Artykul zostal zmieniony lub nie oczekuje juz na akceptacje. Odswiez panel i sprawdz go ponownie",
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"message": "Artykul zostal opublikowany",
	})
}

// Autor pobiera własny artykuł do edycji, także oczekujący.
func (h *DBS) GetArticleForEdit(c *gin.Context) {
	id, ok := getArticleID(c)
	if !ok {
		return
	}

	var article models.Article

	err := h.DB.
		Preload("Images").
		Where("author_id = ?", c.GetUint64("userID")).
		First(&article, id).Error

	if errors.Is(err, gorm.ErrRecordNotFound) {
		c.JSON(http.StatusNotFound, gin.H{
			"error": "Nie znaleziono Twojego artykulu",
		})
		return
	}

	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": "Blad bazy danych",
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"article": article,
	})
}

// Autor zapisuje edycję i przesyła artykuł do ponownej akceptacji.
func (h *DBS) UpdateArticle(c *gin.Context) {
	id, ok := getArticleID(c)
	if !ok {
		return
	}

	var input struct {
		Title    string  `json:"title" binding:"required"`
		Content  string  `json:"content" binding:"required"`
		Category *string `json:"category"`
	}

	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"error": "Nieprawidlowe dane",
		})
		return
	}

	input.Title = strings.TrimSpace(input.Title)
	input.Content = strings.TrimSpace(input.Content)
	if input.Category != nil && !validArticleCategory(strings.TrimSpace(*input.Category)) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Nieznana kategoria"})
		return
	}

	titleLength := utf8.RuneCountInString(input.Title)
	contentLength := utf8.RuneCountInString(input.Content)

	if titleLength < 3 || titleLength > 200 ||
		contentLength == 0 || contentLength > 100000 {
		c.JSON(http.StatusBadRequest, gin.H{
			"error": "Nieprawidlowa dlugosc tytulu lub tresci",
		})
		return
	}

	err := h.DB.Transaction(func(tx *gorm.DB) error {
		var article models.Article

		// Blokada porzadkuje dwie edycje zapisane w tym samym czasie.
		err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
			Where("author_id = ?", c.GetUint64("userID")).
			First(&article, id).Error
		if err != nil {
			return err
		}

		// Starszy artykul dostaje pierwsza kopie przed zmiana tresci.
		var count int64
		if err := tx.Model(&models.ArticleVersion{}).
			Where("article_id = ?", article.ID).
			Count(&count).Error; err != nil {
			return err
		}
		if count == 0 {
			if err := saveArticleVersion(tx, article, article.AuthorID); err != nil {
				return err
			}
		}

		article.Title = input.Title
		article.Content = input.Content
		// Brak pola w starszym kliencie zachowuje dotychczasowa kategorie.
		if input.Category != nil {
			article.Category = strings.TrimSpace(*input.Category)
		}

		if err := tx.Model(&article).Updates(map[string]any{
			"title":             article.Title,
			"content":           article.Content,
			"category":          article.Category,
			"status":            "pending",
			"images_in_content": true,
		}).Error; err != nil {
			return err
		}

		return saveArticleVersion(tx, article, uint(c.GetUint64("userID")))
	})

	if errors.Is(err, gorm.ErrRecordNotFound) {
		c.JSON(http.StatusNotFound, gin.H{
			"error": "Nie znaleziono Twojego artykulu",
		})
		return
	}
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": "Nie udalo sie zapisac edycji",
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"message": "Edycja oczekuje na akceptacje",
	})
}
