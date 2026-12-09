package controllers

import (
	"errors"
	"net/http"
	"os"
	"path"
	"path/filepath"
	"strconv"
	"strings"
	"unicode/utf8"

	"wikipedia/backend/models"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

func getArticleID(c *gin.Context) (uint64, bool) {
	id, err := strconv.ParseUint(c.Param("id"), 10, 64)

	if err != nil || id == 0 {
		c.JSON(http.StatusBadRequest, gin.H{
			"error": "Nieprawidlowe ID artykulu",
		})
		return 0, false
	}

	return id, true
}

const articlePageSize = 20

func validArticleCategory(category string) bool {
	switch category {
	case "", "Układ elektryczny", "Układ hydrauliczny", "Układ mechaniczny", "Klasyczna teoria sterowania":
		return true
	default:
		return false
	}
}

func getArticlePage(c *gin.Context) (int, bool) {
	page, err := strconv.Atoi(c.DefaultQuery("page", "1"))
	if err != nil || page < 1 || page > 1000000 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Nieprawidlowy numer strony"})
		return 0, false
	}
	return page, true
}

func sendArticlePage(c *gin.Context, articles []models.Article, page int) {
	hasMore := len(articles) > articlePageSize
	if hasMore {
		articles = articles[:articlePageSize]
	}
	c.Header("Cache-Control", "no-store")
	c.JSON(http.StatusOK, gin.H{"articles": articles, "page": page, "has_more": hasMore})
}

// GET /articles
func (h *DBS) GetArticles(c *gin.Context) {
	page, ok := getArticlePage(c)
	if !ok {
		return
	}
	articles := []models.Article{}

	fraza := strings.TrimSpace(c.Query("q"))
	dokladnyTytul := strings.TrimSpace(c.Query("title"))
	category := strings.TrimSpace(c.Query("category"))
	if !validArticleCategory(category) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Nieznana kategoria"})
		return
	}

	query := h.DB.
		Select("id", "title", "category", "author_id", "status", "created_at", "updated_at").
		Where("status = ?", "published")

	if dokladnyTytul != "" {
		query = query.Where("LOWER(title) = LOWER(?)", dokladnyTytul)
	} else if fraza != "" {
		query = query.Where("title ILIKE ?", "%"+fraza+"%")
	}
	if category != "" {
		query = query.Where("category = ?", category).Order("LOWER(title) ASC")
	}

	err := query.
		Order("id DESC").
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

// GET /articles/mine - wlasne artykuly, takze oczekujace na akceptacje.
func (h *DBS) GetMyArticles(c *gin.Context) {
	page, ok := getArticlePage(c)
	if !ok {
		return
	}
	articles := []models.Article{}

	err := h.DB.
		Select("id", "title", "category", "author_id", "status", "created_at", "updated_at").
		Where("author_id = ?", c.GetUint64("userID")).
		Order("id DESC").
		Limit(articlePageSize + 1).
		Offset((page - 1) * articlePageSize).
		Find(&articles).Error

	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": "Nie udalo sie pobrac Twoich artykulow",
		})
		return
	}

	sendArticlePage(c, articles, page)
}

// GET /articles/random - losowy opublikowany artykul.
func (h *DBS) GetRandomArticle(c *gin.Context) {
	c.Header("Cache-Control", "no-store")
	var article models.Article

	err := h.DB.
		Preload("Images").
		Where("status = ?", "published").
		Order("RANDOM()").
		Take(&article).Error

	if errors.Is(err, gorm.ErrRecordNotFound) {
		c.JSON(http.StatusNotFound, gin.H{"error": "Brak opublikowanych artykulow"})
		return
	}
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Nie udalo sie wylosowac artykulu"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"article": article})
}

// GET /articles/:id
func (h *DBS) GetArticle(c *gin.Context) {
	id, ok := getArticleID(c)
	if !ok {
		return
	}

	var article models.Article

	err := h.DB.
		Preload("Images").
		Where("status = ?", "published").
		First(&article, id).Error

	if errors.Is(err, gorm.ErrRecordNotFound) {
		c.JSON(http.StatusNotFound, gin.H{
			"error": "Artykul nie istnieje",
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

// POST /articles
func (h *DBS) CreateArticle(c *gin.Context) {
	var input struct {
		Title    string `json:"title" binding:"required"`
		Content  string `json:"content" binding:"required"`
		Category string `json:"category"`
	}

	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"error": "Nieprawidlowe dane",
		})
		return
	}

	input.Title = strings.TrimSpace(input.Title)
	input.Content = strings.TrimSpace(input.Content)
	input.Category = strings.TrimSpace(input.Category)
	if !validArticleCategory(input.Category) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Nieznana kategoria"})
		return
	}

	titleLength := utf8.RuneCountInString(input.Title)

	if titleLength < 3 || titleLength > 200 {
		c.JSON(http.StatusBadRequest, gin.H{
			"error": "Tytul musi miec od 3 do 200 znakow",
		})
		return
	}

	if input.Content == "" ||
		utf8.RuneCountInString(input.Content) > 100000 {
		c.JSON(http.StatusBadRequest, gin.H{
			"error": "Nieprawidlowa dlugosc tresci",
		})
		return
	}

	userID := c.GetUint64("userID")

	if userID == 0 {
		c.JSON(http.StatusUnauthorized, gin.H{
			"error": "Nie jestes zalogowany",
		})
		return
	}

	article := models.Article{
		Title:           input.Title,
		Content:         input.Content,
		Category:        input.Category,
		AuthorID:        uint(userID),
		Images:          []models.ArticleImage{},
		Status:          "pending",
		ImagesInContent: true,
	}

	err := h.DB.Transaction(func(tx *gorm.DB) error {
		if err := tx.Create(&article).Error; err != nil {
			return err
		}
		return saveArticleVersion(tx, article, uint(userID))
	})

	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": "Nie udalo sie utworzyc artykulu",
		})
		return
	}

	c.JSON(http.StatusCreated, gin.H{
		"article": article,
	})
}

// DELETE /articles/:id
func (h *DBS) DeleteArticle(c *gin.Context) {
	id, ok := getArticleID(c)
	if !ok {
		return
	}

	var article models.Article

	err := h.DB.Preload("Images").First(&article, id).Error

	if errors.Is(err, gorm.ErrRecordNotFound) {
		c.JSON(http.StatusNotFound, gin.H{
			"error": "Artykul nie istnieje",
		})
		return
	}

	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": "Blad bazy danych",
		})
		return
	}

	// Usunac moze tylko autor artykulu
	if uint64(article.AuthorID) != c.GetUint64("userID") {
		c.JSON(http.StatusForbidden, gin.H{
			"error": "Nie mozesz usunac cudzego artykulu",
		})
		return
	}

	// Usuniecie rekordow w jednej transakcji
	err = h.DB.Transaction(func(tx *gorm.DB) error {
		if err := tx.
			Where("article_id = ?", article.ID).
			Delete(&models.ArticleImage{}).Error; err != nil {
			return err
		}

		return tx.Delete(&article).Error
	})

	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": "Nie udalo sie usunac artykulu",
		})
		return
	}

	// Usuniecie zdjec z dysku
	for _, img := range article.Images {
		if strings.HasPrefix(img.URL, "/uploads/") {
			filePath := filepath.Join("uploads", path.Base(img.URL))
			_ = os.Remove(filePath)
		}
	}

	c.Status(http.StatusNoContent)
}
