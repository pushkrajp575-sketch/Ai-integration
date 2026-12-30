from pydantic import BaseModel, ConfigDict, Field


class Product(BaseModel):
    id: str
    name: str
    brand: str
    category: str
    price: float = Field(ge=0)
    original_price: float | None = Field(default=None, ge=0)
    rating: float = Field(ge=0, le=5)
    review_count: int = Field(ge=0)
    description: str
    image: str
    badge: str | None = None


class ChatRequest(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    message: str = Field(min_length=1, max_length=1000)


class ChatResponse(BaseModel):
    reply: str
    suggestions: list[str] = Field(default_factory=list)
